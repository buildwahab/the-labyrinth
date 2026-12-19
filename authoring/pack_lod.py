"""Run blender -b authoring/Sentinel.blend -P authoring/pack_lod.py
Generate lightweight far geometry non-destructively, retaining the original joints, colours and custom properties.
"""
import bpy
from pathlib import Path
folder=Path(__file__).resolve().parent
for part in bpy.context.scene.objects:
    if part.type!='MESH':continue
    dec=part.modifiers.new(name='Distance budget',type='DECIMATE')
    dec.ratio=.18 if len(part.data.polygons)>900 else .38
    dec.use_collapse_triangulate=True
bpy.ops.export_scene.gltf(filepath=str(folder.parent/'assets'/'sentinel-far.glb'),export_animations=False,export_extras=True,export_vertex_color='ACTIVE',export_apply=True)
