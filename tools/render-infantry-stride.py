"""Render the two side views of the V4 run from its private Blender rig.
blender -b --factory-startup --python-exit-code 1 -P tools/render-infantry-stride.py -- <V4> <output>
"""
from pathlib import Path
import sys

import bpy
import numpy as np

source, out = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1:])
sys.path.insert(0, str(source / "Source"))
import unit as rig
from tempo import CAMERA, keytime

out.mkdir(exist_ok=True, parents=True)
rig.build()
rig.rig.animation_data_clear()
rest = {n: bone.matrix_local.copy() for n, bone in rig.rig.data.bones.items()}
# All meshes are rigidly weighted to a single joint in this release.
geometry = []
for obj in rig.meshes:
    bone = obj.vertex_groups[0].name
    mesh = obj.data
    mesh.calc_loop_triangles()
    verts = np.empty((len(mesh.vertices), 3), dtype="f")
    mesh.vertices.foreach_get("co", verts.ravel())
    tris = np.empty((len(mesh.loop_triangles), 3), dtype="i")
    mesh.loop_triangles.foreach_get("vertices", tris.ravel())
    geometry.append((bone, verts, tris))


def transform(name, points, pose):
    m = rig.scaled(pose) @ rig.bind[name].inverted()
    return points @ np.array(m.to_3x3()).T + np.array(m.translation)


def stride(frame):
    # Retain the V4 weight transfer and counter-rotation. Each leg alternates
    # load, toe-off and flight. The rig uses cm, -Y forward and +Z up.
    phase = frame % 3
    pose = rig.pose("Run", keytime("Run", frame))
    rise = (-4.3, 1.4, 3.3)[phase]
    pitch = (4.2, 2.8, 1.6)[phase]
    centre = pose["Chest"].translation
    drive = rig.T(0, 0, rise) @ rig.tr(centre) @ rig.X(pitch) @ rig.tr(-centre)
    for name in pose:
        if name.split(".")[0] in ("Chest", "Head", "Prop", "Pad", "Arm", "Forearm", "Hand"):
            pose[name] = drive @ pose[name]
    pose["Hips"].translation.z += rise
    # Forward ankle position, boot pitch and sole clearance at each key.
    push = [(3.5, 0, 0), (-40, 32, 0), (-60, 63, 17)]
    swing = [(-43, 76, 29), (4, 40, 17), (36, -11, 6)]
    for sign, side in rig.sides:
        track = push if (side == "L") == (frame < 3) else swing
        reach, angle, clearance = track[phase]
        foot = "Foot." + side
        ankle = pose[foot].translation.copy()
        ankle.y, ankle.z = -reach, 0
        orientation = rig.Z(sign * 3.5) @ rig.X(angle)
        floor = min(transform(foot, verts, orientation)[:, 2].min()
                    for name, verts, _ in geometry if name == foot)
        ankle.z = clearance - floor * 100
        hip = pose["Hips"] @ rig.V((sign * 10.49, 0, 0))
        assert (hip - ankle).length < 86.53, (frame, side, hip, ankle)
        knee = rig.IK(hip, ankle, (sign * .135, -1, 0), 43.03, 43.5)
        pose["Thigh." + side] = rig.down(hip, knee, (1, .153 * sign, 0))
        pose["Shin." + side] = rig.down(knee, ankle, (1, .113 * sign, 0))
        pose[foot] = rig.tr(ankle) @ orientation
    return pose


for i in range(6):
    pose = stride(i)
    local = {name: rig.scaled(m) @ rig.bind[name].inverted() @ rest[name]
             for name, m in pose.items()}
    for name, parent in rig.parents.items():
        relative = rest[parent] @ local[parent].inverted() if parent else rig.I
        rig.rig.pose.bones[name].matrix_basis = rest[name].inverted() @ relative @ local[name]
    bpy.context.view_layer.update()
    # Export exactly the posed triangles for the game's regular shadow projection.
    chunks = []
    for name, verts, tris in geometry:
        points = transform(name, verts, pose[name])
        chunks.append((points[:, [0, 2, 1]] * [1, 1, -1])[tris])
    triangles = np.concatenate(chunks).astype("<f4")
    floor = triangles[:, :, 1].min() * 100
    assert abs(floor - (0, 0, 6)[i % 3]) < .02, (i, floor)
    print("Stride", i, "hip", round(pose["Hips"].translation.z, 1),
          "floor", round(floor, 1), flush=True)
    triangles.tofile(out / f"stride-{i}.bin")
    for d in (0, 4):
        rig.camera(CAMERA[d], 28, 2.436, (0, 0, .897), 600)
        rig.sc.cycles.samples = 18
        rig.sc.render.image_settings.file_format = "PNG"
        rig.sc.render.image_settings.color_mode = "RGBA"
        rig.sc.render.filepath = str(out / f"stride-{d}-{i}.png")
        bpy.ops.render.render(write_still=True)
