import * as THREE from 'three';
import { TOON_GRADIENT, addInkHull, addComicEdges } from './world.js';

function toonMat(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: TOON_GRADIENT });
}

export function createChibiWalker({ shirtColor, pantsColor, hatColor, style = 'cap', name }) {
  const group = new THREE.Group();
  group.userData.walkerName = name;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 12),
    new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.3 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const legMat = toonMat(pantsColor);
  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 8), legMat);
  leftLeg.position.set(-0.08, 0.12, 0);
  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 8), legMat);
  rightLeg.position.set(0.08, 0.12, 0);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.32, 10), toonMat(shirtColor));
  body.position.y = 0.36;
  addInkHull(body, 1.09);

  const armMat = toonMat(shirtColor);
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 6), armMat);
  leftArm.position.set(-0.21, 0.38, 0);
  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 6), armMat);
  rightArm.position.set(0.21, 0.38, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), toonMat(0xfed7aa));
  head.position.y = 0.7;
  addInkHull(head, 1.08);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 6), eyeMat);
  eyeL.position.set(-0.08, 0.72, 0.21);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 6), eyeMat);
  eyeR.position.set(0.08, 0.72, 0.21);

  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff2e4c });
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), blushMat);
  blushL.scale.set(1.2, 0.6, 0.4);
  blushL.position.set(-0.14, 0.65, 0.19);
  const blushR = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), blushMat);
  blushR.scale.set(1.2, 0.6, 0.4);
  blushR.position.set(0.14, 0.65, 0.19);

  // 依據角色類型製作截然不同的頭飾與造型配件
  const headAccessory = new THREE.Group();
  headAccessory.position.y = 0.72;

  if (style === 'wizard') {
    // 紫星魔法師：高尖巫師帽 + 金色帽帶
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14), toonMat(hatColor));
    brim.position.y = 0.16;
    addInkHull(brim, 1.06);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.48, 12), toonMat(hatColor));
    cone.position.y = 0.4;
    cone.rotation.z = -0.12;
    addInkHull(cone, 1.08);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.06, 12), toonMat(0xfde047));
    band.position.y = 0.21;
    headAccessory.add(brim, cone, band);
  } else if (style === 'magnate') {
    // 綠野大亨：紳士高禮帽 + 俏皮小鬍子
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 14), toonMat(0x1e293b));
    brim.position.y = 0.17;
    addInkHull(brim, 1.06);
    const topHat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 12), toonMat(0x1e293b));
    topHat.position.y = 0.34;
    addInkHull(topHat, 1.08);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.208, 0.06, 12), toonMat(hatColor));
    ribbon.position.y = 0.22;
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), toonMat(0x451a03));
    mustache.position.set(0, -0.09, 0.23);
    addComicEdges(mustache);
    headAccessory.add(brim, topHat, ribbon, mustache);
  } else if (style === 'explorer') {
    // 藍衣探險家：棕色蓬鬆頭髮 + 額頭探險護目鏡
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      toonMat(hatColor)
    );
    hair.position.y = 0.02;
    addInkHull(hair, 1.07);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 6), toonMat(hatColor));
    tuft.position.set(0.04, 0.28, 0.06);
    tuft.rotation.z = -0.35;
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.09), toonMat(0xfacc15));
    goggles.position.set(0, 0.14, 0.21);
    addComicEdges(goggles);
    headAccessory.add(hair, tuft, goggles);
  } else {
    // 紅帽小富翁：經典紅色鴨舌帽（前伸帽簷）
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      toonMat(hatColor)
    );
    cap.position.y = 0.02;
    addInkHull(cap, 1.08);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.22), toonMat(hatColor));
    visor.position.set(0, 0.11, 0.22);
    visor.rotation.x = 0.12;
    addComicEdges(visor);
    headAccessory.add(cap, visor);
  }

  group.add(leftLeg, rightLeg, body, leftArm, rightArm, head, eyeL, eyeR, blushL, blushR, headAccessory);

  return {
    mesh: group,
    animateWalk(time, speed = 10.5) {
      const phase = time * speed;
      const swing = Math.sin(phase) * 0.78;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.95;
      rightArm.rotation.x = swing * 0.95;

      const hop = Math.abs(Math.sin(phase));
      const stretch = 1 + (hop - 0.5) * 0.18;
      const squash = 1 / Math.sqrt(stretch);
      group.scale.set(squash, stretch, squash);
      body.position.y = 0.36 + hop * 0.08;
      head.position.y = 0.7 + hop * 0.09;
      headAccessory.position.y = 0.72 + hop * 0.09;
    }
  };
}
