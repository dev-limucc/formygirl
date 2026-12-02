// Drives the Blender skeleton: rotations are given in the teddy's own model space
// (x right, y up, z towards her) and turned into each bone's local rotation.
import * as THREE from 'three';

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);

export class Rig {
  constructor(model) {
    this.b = model.bones;
    model.root.updateMatrixWorld(true);
    this.rest = {};
    for (const [name, bone] of Object.entries(this.b)) {
      const world = bone.getWorldQuaternion(new THREE.Quaternion());
      const parentInv = bone.parent ? bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert() : new THREE.Quaternion();
      this.rest[name] = { local: bone.quaternion.clone(), world, parentInv };
    }
  }
  // rotate a bone by D (model space) about its own joint; valid while its parent is at rest
  _apply(name, D) {
    const r = this.rest[name], bone = this.b[name];
    if (!bone) return;
    bone.quaternion.copy(r.parentInv).multiply(D).multiply(r.world);
  }
  head(pitch, yaw, roll) {
    e.set(pitch, yaw, roll, 'YXZ');
    this._apply('head', qa.setFromEuler(e));
  }
  // raise: sideways/up, fwd: reach towards her
  arm(side, raise, fwd) {
    qa.setFromAxisAngle(Z, side > 0 ? raise : -raise);
    qb.setFromAxisAngle(X, -fwd);
    this._apply(side > 0 ? 'arm_L' : 'arm_R', qa.multiply(qb));
  }
  leg(side, lift) {
    this._apply(side > 0 ? 'leg_L' : 'leg_R', qa.setFromAxisAngle(X, -lift));
  }
  // ears hang off the (moving) head, so they turn in their own local frame
  ear(side, flop, twist = 0) {
    const name = side > 0 ? 'ear_L' : 'ear_R', bone = this.b[name];
    if (!bone) return;
    e.set(twist, 0, side > 0 ? -flop : flop);
    bone.quaternion.copy(this.rest[name].local).multiply(qa.setFromEuler(e));
  }
}
