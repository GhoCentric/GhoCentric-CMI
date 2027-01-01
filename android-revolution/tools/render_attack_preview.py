"""Optional offline Blender visual inspection of original baked game meshes.
blender -b -t 4 -P tools/render_attack_preview.py -- OUTPUT_DIR
"""
import bpy, json, sys
from pathlib import Path
from mathutils import Vector

root = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
clips = json.loads((root / "poses.json").read_text())
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 4
scene.cycles.use_denoising = False
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 360
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (.18, .22, .25, 1)
scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = .65

def light(name, location, power):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.shape, data.size = power, "DISK", 3
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0, 0, 1)) - obj.location).to_track_quat("-Z", "Y").to_euler()

light("key", (2, -4, 4), 480)
light("fill", (-3, -1, 3), 260)
light("rim", (-2, 4, 3), 410)
camera = bpy.data.cameras.new("Review")
camera.type, camera.ortho_scale = "ORTHO", 2.70
cam = bpy.data.objects.new("Review", camera)
scene.collection.objects.link(cam)
scene.camera = cam
mat = bpy.data.materials.new("Original vertex colors")
mat.use_nodes = True
nodes = mat.node_tree.nodes
color = nodes.new("ShaderNodeVertexColor")
color.layer_name = "Color"
mat.node_tree.links.new(color.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.001))
floor = bpy.context.object
floor_mat = bpy.data.materials.new("Flat reference floor")
floor_mat.diffuse_color = (.20, .22, .23, 1)
floor.data.materials.append(floor_mat)

def cv(v):
    return (v[0], -v[2], v[1])

for clip in clips:
    objects = []
    for topology, points in zip(clip["topologies"], clip["frames"][0]["points"]):
        idx = topology["idx"]
        mesh = bpy.data.meshes.new(topology["name"])
        mesh.from_pydata([cv(v) for v in points], [], [idx[i:i+3] for i in range(0, len(idx), 3)])
        mesh.update()
        obj = bpy.data.objects.new(topology["name"], mesh)
        scene.collection.objects.link(obj)
        objects.append(obj)
        layer = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
        for i, c in enumerate(layer.data):
            c.color = (*topology["colors"][i], 1)
        mesh.materials.append(mat)
        for face in mesh.polygons:
            face.use_smooth = True
    for i, frame in enumerate(clip["frames"]):
        for obj, points in zip(objects, frame["points"]):
            obj.data.vertices.foreach_set("co", [x for v in points for x in cv(v)])
            obj.data.update()
        for view, location in [("front", (0, -6, 1.65)), ("side", (-6, -.65, 1.65)), ("rear", (0, 6, 1.65))]:
            cam.location = location
            cam.rotation_euler = (Vector((0, -.20, 1.03)) - cam.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = str(root / f'{clip["name"]}_{view}_{i:03}.png')
            bpy.ops.render.render(write_still=True)
    for obj in objects:
        mesh = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
