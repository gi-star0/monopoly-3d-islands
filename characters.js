import * as THREE from 'three';

function charMat(color, roughness = 0.62, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function createChibiWalker({ shirtColor, pantsColor, hatColor, style = 'richie', name }) {
  const group = new THREE.Group();
  group.userData.walkerName = name;

  const isAfu = style === 'afu' || style === 'magnate';
  const isZimilu = style === 'zimilu' || style === 'wizard';
  const isRocky = style === 'rocky' || style === 'explorer';

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(isAfu ? 0.34 : 0.28, 18),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.26, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // Legs & rounded shoes
  const legSpread = isAfu ? 0.105 : 0.088;
  const legRadius = isAfu ? 0.078 : 0.064;
  const legMat = charMat(pantsColor, 0.75);
  const shoeCol = isAfu ? 0x49382c : isZimilu ? 0x3b3944 : 0x3f414b;
  const shoeMat = charMat(shoeCol, 0.68);

  function buildLeg(sideX) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideX, 0.22, 0);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(legRadius, legRadius * 0.96, 0.18, 12), legMat);
    legMesh.position.y = -0.09;
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(legRadius * 1.15, 12, 10), shoeMat);
    shoe.scale.set(1.0, 0.72, 1.32);
    shoe.position.set(0, -0.18, 0.025);
    shoe.castShadow = true;
    legPivot.add(legMesh, shoe);
    return legPivot;
  }

  const leftLeg = buildLeg(-legSpread);
  const rightLeg = buildLeg(legSpread);

  // Torso & outfit
  const torso = new THREE.Group();
  torso.position.y = 0.38;

  if (isZimilu) {
    // Flared purple witch cloak + collar + front yellow bow
    const cloak = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.31, 0.39, 18), charMat(shirtColor, 0.68));
    cloak.castShadow = true;
    cloak.receiveShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.038, 10, 18), charMat(0x6b3fa0, 0.68));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.18;
    const bowMat = charMat(0xf8d353, 0.48);
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.025), bowMat);
    bowL.position.set(-0.032, 0.13, 0.165);
    bowL.rotation.z = 0.28;
    const bowR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.025), bowMat);
    bowR.position.set(0.032, 0.13, 0.165);
    bowR.rotation.z = -0.28;
    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), bowMat);
    bowKnot.position.set(0, 0.13, 0.17);
    torso.add(cloak, collar, bowL, bowR, bowKnot);
  } else if (isAfu) {
    // Chubby round green sweater
    const sweater = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.36, 18), charMat(shirtColor, 0.68));
    sweater.scale.set(1.12, 1.0, 1.05);
    sweater.castShadow = true;
    sweater.receiveShadow = true;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), charMat(shirtColor, 0.68));
    belly.scale.set(1.08, 0.72, 1.0);
    belly.position.y = -0.02;
    torso.add(sweater, belly);
  } else if (isRocky) {
    // Sky-blue zip jacket + 3D explorer backpack + shoulder straps
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.22, 0.36, 16), charMat(shirtColor, 0.62));
    jacket.castShadow = true;
    jacket.receiveShadow = true;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 10, 16), charMat(0x0284c7, 0.62));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.175;
    const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.3, 0.02), charMat(0x0369a1, 0.5));
    zipLine.position.set(0, -0.01, 0.19);

    const packMat = charMat(0x5a504a, 0.78);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.27, 0.14), packMat);
    pack.position.set(0, 0.01, -0.2);
    pack.castShadow = true;
    const packFlap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), charMat(0x4a403a, 0.78));
    packFlap.scale.set(1.0, 0.55, 0.6);
    packFlap.position.set(0, 0.11, -0.2);
    [-0.105, 0.105].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 14, Math.PI * 1.15), packMat);
      strap.rotation.y = Math.PI / 2;
      strap.position.set(sx, 0.04, -0.03);
      torso.add(strap);
    });
    torso.add(jacket, collar, zipLine, pack, packFlap);
  } else {
    // Richie: oversized yellow hoodie + cozy folded hood on back of neck
    const hoodie = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.245, 0.37, 16), charMat(shirtColor, 0.64));
    hoodie.castShadow = true;
    hoodie.receiveShadow = true;
    const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.045, 10, 18), charMat(0xf59e0b, 0.66));
    hoodCollar.rotation.x = Math.PI / 2;
    hoodCollar.position.y = 0.175;
    const hoodFold = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), charMat(shirtColor, 0.65));
    hoodFold.scale.set(1.15, 0.62, 0.8);
    hoodFold.position.set(0, 0.14, -0.15);
    torso.add(hoodie, hoodCollar, hoodFold);
  }

  // Arms & hands
  const armMat = charMat(shirtColor, 0.64);
  const skinMat = charMat(0xf9d6b3, 0.56);
  const armOffsetX = isAfu ? 0.28 : isZimilu ? 0.22 : 0.215;

  function buildArm(sideX) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideX, 0.49, 0);
    if (!isZimilu) {
      const sleeveTopR = isAfu ? 0.068 : 0.05;
      const sleeveBotR = isAfu ? 0.072 : 0.074;
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(sleeveTopR, sleeveBotR, 0.21, 10), armMat);
      sleeve.position.y = -0.1;
      sleeve.rotation.z = sideX < 0 ? -0.18 : 0.18;
      sleeve.castShadow = true;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(isAfu ? 0.058 : 0.048, 10, 10), skinMat);
      hand.position.set(sideX < 0 ? -0.02 : 0.02, -0.22, 0.01);
      armPivot.add(sleeve, hand);
    } else {
      // Subtle hand peeking beneath witch cloak
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
      hand.position.set(sideX < 0 ? -0.02 : 0.02, -0.23, 0.04);
      armPivot.add(hand);
    }
    return armPivot;
  }

  const leftArm = buildArm(-armOffsetX);
  const rightArm = buildArm(armOffsetX);

  // Head & kawaii facial features
  const headGroup = new THREE.Group();
  headGroup.position.y = isAfu ? 0.73 : 0.72;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 18), skinMat);
  if (isAfu) head.scale.set(1.13, 0.98, 1.06);
  head.castShadow = true;
  head.receiveShadow = true;

  const faceZ = isAfu ? 0.242 : 0.225;
  const eyeMat = charMat(0x3b251e, 0.25);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [-0.088, 0.088].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeMat);
    eye.scale.set(0.88, 1.25, 0.6);
    eye.position.set(ex, 0.015, faceZ);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), glintMat);
    glint.position.set(ex + 0.008, 0.032, faceZ + 0.018);
    headGroup.add(eye, glint);
  });

  const blushMat = charMat(0xf4978e, 0.72);
  [-0.155, 0.155].forEach((bx) => {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), blushMat);
    blush.scale.set(1.15, 0.78, 0.35);
    blush.position.set(bx, -0.055, faceZ - 0.015);
    headGroup.add(blush);
  });

  // Character-specific hair, hats & facial hair
  if (isZimilu) {
    // Lavender-silver bob hair + large tilted pointed purple witch hat with yellow ribbon
    const hairMat = charMat(0xd2cce0, 0.68);
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.262, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hairMat
    );
    hairCap.rotation.x = -0.18;
    hairCap.castShadow = true;
    // Side hair locks framing cheeks
    [-0.22, 0.22].forEach((lx) => {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.14, 6, 10), hairMat);
      lock.position.set(lx, -0.06, 0.04);
      headGroup.add(lock);
    });
    // Straight bangs
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.12), hairMat);
    bangs.position.set(0, 0.11, 0.2);

    const hatMat = charMat(hatColor, 0.64);
    const witchHat = new THREE.Group();
    witchHat.position.set(0, 0.17, 0);
    witchHat.rotation.z = -0.06;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.038, 22), hatMat);
    brim.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.245, 0.07, 18), charMat(0xf8d353, 0.45));
    band.position.y = 0.05;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.38, 18), hatMat);
    cone.position.set(0.02, 0.22, -0.02);
    cone.rotation.z = -0.18;
    cone.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 12), hatMat);
    tip.position.set(0.11, 0.39, -0.02);
    tip.rotation.z = -0.68;
    witchHat.add(brim, band, cone, tip);

    headGroup.add(hairCap, bangs, witchHat);
  } else if (isAfu) {
    // Big bushy dark-brown oval beard + flat-crowned brown safari hat
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), charMat(0x4a352a, 0.78));
    beard.scale.set(1.25, 0.78, 0.55);
    beard.position.set(0, -0.075, faceZ + 0.008);
    headGroup.add(beard);

    const hatMat = charMat(hatColor, 0.68);
    const safariHat = new THREE.Group();
    safariHat.position.set(0, 0.2, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.035, 22), hatMat);
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.205, 0.16, 18), hatMat);
    crown.position.y = 0.095;
    crown.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.204, 0.045, 18), charMat(0x5c3d28, 0.65));
    band.position.y = 0.04;
    safariHat.add(brim, crown, band);
    headGroup.add(safariHat);
  } else if (isRocky) {
    // Fluffy caramel-brown hair + brown cap with bright yellow front patch & visor
    const hairMat = charMat(0xc67e3d, 0.72);
    const backHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
      hairMat
    );
    backHair.rotation.x = -0.25;
    backHair.castShadow = true;
    [-0.13, 0, 0.13].forEach((bx) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), hairMat);
      puff.position.set(bx, 0.095, 0.205);
      headGroup.add(puff);
    });
    [-0.22, 0.22].forEach((sx) => {
      const sideFluff = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), hairMat);
      sideFluff.position.set(sx, 0.04, 0.06);
      headGroup.add(sideFluff);
    });

    const capMat = charMat(hatColor, 0.62);
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.262, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      capMat
    );
    capDome.position.y = 0.065;
    capDome.castShadow = true;
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.036, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72), capMat);
    visor.position.set(0, 0.125, 0.16);
    visor.rotation.x = 0.12;
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.04), charMat(0xfacc15, 0.48));
    patch.position.set(0, 0.195, 0.22);
    patch.rotation.x = -0.28;
    headGroup.add(backHair, capDome, visor, patch);
  } else {
    // Richie: cherry-red rounded bob hair with bangs & cheek locks (no hat)
    const hairMat = charMat(hatColor, 0.64);
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hairMat
    );
    hairCap.rotation.x = -0.22;
    hairCap.castShadow = true;
    [-0.1, 0, 0.1].forEach((bx, idx) => {
      const bang = new THREE.Mesh(new THREE.SphereGeometry(idx === 1 ? 0.088 : 0.078, 10, 10), hairMat);
      bang.scale.set(1.05, 1.15, 0.68);
      bang.position.set(bx, 0.115, 0.21);
      headGroup.add(bang);
    });
    [-0.215, 0.215].forEach((lx) => {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.15, 6, 10), hairMat);
      lock.position.set(lx, -0.045, 0.08);
      headGroup.add(lock);
    });
    headGroup.add(hairCap);
  }

  headGroup.add(head);
  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, headGroup);

  const baseHeadY = headGroup.position.y;
  const baseTorsoY = torso.position.y;
  const baseArmY = leftArm.position.y;

  return {
    mesh: group,
    animateWalk(time, speed = 10.5) {
      const phase = time * speed;
      const swing = Math.sin(phase) * 0.72;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.88;
      rightArm.rotation.x = swing * 0.88;

      const hop = Math.abs(Math.sin(phase));
      const stretch = 1 + (hop - 0.5) * 0.16;
      const squash = 1 / Math.sqrt(stretch);
      group.scale.set(squash, stretch, squash);
      torso.position.y = baseTorsoY + hop * 0.07;
      leftArm.position.y = baseArmY + hop * 0.07;
      rightArm.position.y = baseArmY + hop * 0.07;
      headGroup.position.y = baseHeadY + hop * 0.085;
    }
  };
}
