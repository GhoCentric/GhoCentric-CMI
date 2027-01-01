"""Blender playblast of the actual game mesh vertices, sampled from the cinematic timeline."""
import bpy, json, sys
from pathlib import Path
from mathutils import Vector
root=Path(sys.argv[sys.argv.index("--")+1])
data=json.loads((root/"poses.json").read_text())
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine="BLENDER_WORKBENCH"
scene.display.shading.light="STUDIO"
scene.display.shading.color_type="VERTEX"
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type="BOTH"
scene.display.shading.background_type="WORLD"
scene.world.color=(.24,.26,.24)
scene.render.resolution_x=640
scene.render.resolution_y=360
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.view_settings.view_transform="Standard"
camdata=bpy.data.cameras.new("Review")
camdata.type="ORTHO"
mode=data["mode"]
camdata.ortho_scale=3.65 if mode=="rest" else 5.0 if mode=="walkCapture" else 4.8 if mode=="sweepFinish" else 5.6
cam=bpy.data.objects.new("Review",camdata);scene.collection.objects.link(cam);scene.camera=cam
z=.15 if mode=="rest" else 1.47 if mode=="walkCapture" else .82 if mode=="sweepFinish" else 1.54
angle=(2.2,-4.5,2.0) if mode=="rest" else (-5,-1.45,2.2)
cam.location=Vector((angle[0],angle[1]-z,angle[2]))
cam.rotation_euler=(Vector((0,-z,.77))-cam.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.mesh.primitive_plane_add(size=20,location=(0,0,-.001))
floor=bpy.context.object
def cv(v):return (v[0],-v[2],v[1])
objects=[]
for topo,points in zip(data["topologies"],data["frames"][0]["points"]):
    m=bpy.data.meshes.new(topo["name"])
    idx=topo["idx"]
    m.from_pydata([cv(v) for v in points],[],[idx[i:i+3] for i in range(0,len(idx),3)])
    m.update()
    ob=bpy.data.objects.new(topo["name"],m);scene.collection.objects.link(ob);objects.append(ob)
    color=m.color_attributes.new(name="Color",type="FLOAT_COLOR",domain="POINT")
    for i,c in enumerate(color.data):c.color=(*topo["colors"][i],1)
    m.color_attributes.active_color=color
    for face in m.polygons:face.use_smooth=True
for i,frame in enumerate(data["frames"]):
    for ob,points in zip(objects,frame["points"]):
        ob.data.vertices.foreach_set("co",[x for v in points for x in cv(v)])
        ob.data.update()
    scene.render.filepath=str(root/f"frame_{i:04}.png")
    bpy.ops.render.render(write_still=True)
