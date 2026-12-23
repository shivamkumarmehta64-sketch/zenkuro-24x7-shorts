"""Headless Blender (bpy) 3D scene generator for @ZenkuroAnime vertical Shorts (1080x1920 @ 30fps).

Run headless (safe for Google Colab / CI — no open MCP socket required):
    blender --background --python studio/blender_scene_template.py -- --out Output/blender_aura.mp4
"""

import argparse
import math
import sys

try:
    import bpy
except ImportError as exc:
    raise SystemExit("Run this script inside Blender: blender --background --python studio/blender_scene_template.py") from exc


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="Output/blender_aura.mp4")
    parser.add_argument("--frames", type=int, default=90, help="Frame count (90 frames = 3.0s @ 30fps)")
    return parser.parse_args(argv)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_render(out_path: str, total_frames: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [e.identifier for e in scene.render.bl_rna.properties["render"].fixed_type.properties["engine"].enum_items] else "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = total_frames
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.filepath = out_path
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("ZenkuroObsidian")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.015, 0.018, 0.032, 1.0)  # Obsidian #080A12
        bg.inputs[1].default_value = 0.6


def build_monolith_and_ring(total_frames: int) -> None:
    # Dark obsidian floor
    bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor_mat = bpy.data.materials.new("ObsidianFloor")
    floor_mat.use_nodes = True
    bsdf = floor_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.02, 0.024, 0.04, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.18
        bsdf.inputs["Metallic"].default_value = 0.7
    floor.data.materials.append(floor_mat)

    # Central dramatic monolith
    bpy.ops.mesh.primitive_cube_add(size=1.4, location=(0, 0, 2.2))
    monolith = bpy.context.active_object
    monolith.scale = (0.85, 0.45, 2.4)
    mono_mat = bpy.data.materials.new("MonolithCore")
    mono_mat.use_nodes = True
    m_bsdf = mono_mat.node_tree.nodes.get("Principled BSDF")
    if m_bsdf:
        m_bsdf.inputs["Base Color"].default_value = (0.04, 0.04, 0.07, 1.0)
        m_bsdf.inputs["Metallic"].default_value = 0.9
        m_bsdf.inputs["Roughness"].default_value = 0.22
    monolith.data.materials.append(mono_mat)

    monolith.rotation_euler = (0, 0, 0)
    monolith.keyframe_insert(data_path="rotation_euler", frame=1)
    monolith.rotation_euler = (0, 0, math.pi * 0.45)
    monolith.keyframe_insert(data_path="rotation_euler", frame=total_frames)

    # Crimson aura ring
    bpy.ops.mesh.primitive_torus_add(major_radius=2.1, minor_radius=0.06, location=(0, 0, 2.2))
    ring = bpy.context.active_object
    ring_mat = bpy.data.materials.new("CrimsonAura")
    ring_mat.use_nodes = True
    r_bsdf = ring_mat.node_tree.nodes.get("Principled BSDF")
    if r_bsdf:
        r_bsdf.inputs["Base Color"].default_value = (1.0, 0.176, 0.22, 1.0)
        if "Emission Color" in r_bsdf.inputs:
            r_bsdf.inputs["Emission Color"].default_value = (1.0, 0.176, 0.22, 1.0)
            r_bsdf.inputs["Emission Strength"].default_value = 14.0
    ring.data.materials.append(ring_mat)

    ring.rotation_euler = (math.radians(68), 0, 0)
    ring.keyframe_insert(data_path="rotation_euler", frame=1)
    ring.rotation_euler = (math.radians(68), math.radians(180), math.radians(120))
    ring.keyframe_insert(data_path="rotation_euler", frame=total_frames)


def setup_camera_and_lights(total_frames: int) -> None:
    bpy.ops.object.light_add(type="AREA", location=(-3.8, -2.2, 4.4))
    rim_red = bpy.context.active_object
    rim_red.data.color = (1.0, 0.176, 0.22)  # Crimson #FF2D38
    rim_red.data.energy = 650.0
    rim_red.data.size = 3.0

    bpy.ops.object.light_add(type="AREA", location=(3.6, -1.6, 5.2))
    key_gold = bpy.context.active_object
    key_gold.data.color = (1.0, 0.8, 0.4)  # Gold #FFCC66
    key_gold.data.energy = 420.0
    key_gold.data.size = 2.6

    bpy.ops.object.camera_add(location=(0, -8.8, 2.7), rotation=(math.radians(84), 0, 0))
    cam = bpy.context.active_object
    bpy.context.scene.camera = cam
    cam.data.lens = 35
    cam.keyframe_insert(data_path="location", frame=1)
    cam.location = (0, -6.2, 2.4)
    cam.keyframe_insert(data_path="location", frame=total_frames)


def main() -> None:
    args = parse_args()
    clear_scene()
    setup_render(args.out, args.frames)
    build_monolith_and_ring(args.frames)
    setup_camera_and_lights(args.frames)
    bpy.ops.render.render(animation=True)


if __name__ == "__main__":
    main()
