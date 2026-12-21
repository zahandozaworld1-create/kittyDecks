# Builds the 3D booster pack in Blender and exports public/models/pack.glb.
# Run: python3 -m venv v && v/bin/pip install bpy && v/bin/python scripts/pack-model.py [preview.png]
# then shrink it: npx @gltf-transform/cli quantize public/models/pack.glb public/models/pack.glb
# Two objects: "Strip" (above the tear, flies off) and "Body". Each has a "Front" and a "Back" material;
# the site paints the set's art onto Front at runtime. UVs run 0..1 over the whole pack on both faces.
import math, sys, random
import bpy, bmesh
from mathutils import noise, Vector

W, H = 1.0, 1.65          # pack size (a real booster is about 6.5 x 11 cm)
NX, NY = 40, 96           # grid
CRIMP = 0.075             # seal height at top and bottom, as a share of H
SEAM = 0.035              # side seam width, as a share of W
TEAR = 0.15               # tear line, share of H from the top
PUFF = 0.05               # how far each face bulges out
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)

def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def depth(u, v):
    """How far the face bulges at (u, v) in 0..1, 0 at the seals."""
    sx = math.sin(math.pi * max(0.0, min(1.0, (u - SEAM) / (1 - 2 * SEAM)))) ** 0.45
    d = min(v - CRIMP, 1 - CRIMP - v)  # distance from the nearer seal
    sy = smooth(d / 0.16) ** 0.6 if d > 0 else 0.0
    base = PUFF * sx * sy
    # Foil pinches into creases where it meets the seals, and crinkles a little all over.
    pinch = (1 - sy) * sy * 4 * 0.012 * math.sin((u * 9 + (v if v < 0.5 else -v) * 5) * math.pi * 2)
    crinkle = 0.004 * noise.noise(Vector((u * 7, v * 7, 0.3))) + 0.0015 * noise.noise(Vector((u * 23, v * 23, 1.7)))
    return max(0.0, base + (pinch + crinkle) * sx * sy)

# The row the tear runs along, with a ragged offset per column.
tear_row = round(TEAR * NY)
jag = [0.0 if i in (0, NX) else random.uniform(-0.35, 0.35) for i in range(NX + 1)]

def v_at(i, j):
    v = j / NY
    if j == tear_row:
        v += jag[i] / NY
    return v

def build(name, rows):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    front = bpy.data.materials.get("Front") or bpy.data.materials.new("Front")
    back = bpy.data.materials.get("Back") or bpy.data.materials.new("Back")
    mesh.materials.append(front); mesh.materials.append(back)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for side, mat in ((-1, 0), (1, 1)):  # -Y is the front (it becomes +Z in glTF)
        grid = {}
        for j in rows:
            for i in range(NX + 1):
                u, v = i / NX, v_at(i, j)
                grid[i, j] = bm.verts.new(((u - 0.5) * W, side * depth(u, v), (0.5 - v) * H))
        rs = list(rows)
        for a, b in zip(rs, rs[1:]):
            for i in range(NX):
                quad = [grid[i, a], grid[i + 1, a], grid[i + 1, b], grid[i, b]]
                if side == 1:
                    quad.reverse()
                f = bm.faces.new(quad)
                f.material_index = mat
                f.smooth = True
                for loop in f.loops:
                    p = loop.vert.co
                    uu, vv = p.x / W + 0.5, 0.5 - p.z / H
                    loop[uv].uv = (uu if side == -1 else 1 - uu, 1 - vv)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)  # weld front to back along the seals
    bm.normal_update()
    bm.to_mesh(mesh); bm.free()
    return obj

strip = build("Strip", range(0, tear_row + 1))
body = build("Body", range(tear_row, NY + 1))

bpy.ops.export_scene.gltf(filepath="public/models/pack.glb", export_format="GLB", export_yup=True,
                          export_materials="PLACEHOLDER", export_apply=True)
print("exported", sum(len(o.data.vertices) for o in (strip, body)), "vertices")

# Optional preview render to check the shape.
if len(sys.argv) > 1 and sys.argv[-1].endswith(".png"):
    for m in bpy.data.materials:
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (0.75, 0.12, 0.1, 1) if m.name == "Front" else (0.6, 0.6, 0.65, 1)
        bsdf.inputs["Metallic"].default_value = 0.9
        bsdf.inputs["Roughness"].default_value = 0.25
    world = bpy.data.worlds.new("w"); bpy.context.scene.world = world
    world.use_nodes = True; world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.4, 0.4, 0.45, 1)
    for loc, e in (((2, -3, 2), 300), ((-2, -2, -1), 120), ((0, 3, 1), 150)):
        light = bpy.data.objects.new("L", bpy.data.lights.new("L", "AREA")); light.data.energy = e; light.data.size = 2
        light.location = loc; light.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(light)
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); bpy.context.collection.objects.link(cam)
    cam.location = (1.6, -2.6, 0.5); cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    strip.location.z += 0.08; strip.rotation_euler.y = -0.2
    s = bpy.context.scene; s.camera = cam; s.render.engine = "CYCLES"; s.cycles.samples = 48
    s.render.resolution_x, s.render.resolution_y = 600, 800; s.render.filepath = sys.argv[-1]
    bpy.ops.render.render(write_still=True)
