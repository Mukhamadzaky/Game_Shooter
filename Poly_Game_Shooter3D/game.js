import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// --- CONFIG ---
const COLORS = {
    sky: 0x87CEEB,
    ground: 0x33aa33,
    fog: 0x87CEEB
};

// --- GLOBALS ---
let camera, scene, renderer, controls;
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let canJump = false;
let prevTime = performance.now();
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();

// Game Objects
const bullets = [];
const enemies = [];
const obstacles = [];
const particles = []; 
const clouds = [];

let score = 0;
let lastEnemySpawn = 0;
let playerHealth = 100;
let isInvincible = false;
let isGameOver = false; // Status Game Over

// Materials
const matSkin = new THREE.MeshStandardMaterial({ color: 0xffccaa, flatShading: true });
const matShirt = new THREE.MeshStandardMaterial({ color: 0x880000, flatShading: true });
const matPants = new THREE.MeshStandardMaterial({ color: 0x222222, flatShading: true });
const matSurrender = new THREE.MeshStandardMaterial({ color: 0x3366ff, flatShading: true });
const matCloud = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, opacity: 0.8, transparent: true });

init();
animate();

function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.sky);
    scene.fog = new THREE.Fog(COLORS.fog, 20, 100);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.userData = { height: 1.7 };
    camera.position.set(0, 1.7, 10);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8);
    scene.add(hemiLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(50, 100, 50);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    scene.add(dirLight);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    // Controls & Menu
    controls = new PointerLockControls(camera, document.body);
    const menu = document.getElementById('menu');
    
    // Start Button
    document.getElementById('btn-start').addEventListener('click', () => {
        if(!isGameOver) controls.lock();
    });

    // Restart Button (Game Over)
    document.getElementById('btn-restart').addEventListener('click', () => {
        location.reload();
    });

    controls.addEventListener('lock', () => menu.style.display = 'none');
    controls.addEventListener('unlock', () => {
        if(!isGameOver) menu.style.display = 'flex';
    });
    
    scene.add(controls.getObject());

    setupInputs();
    createWorld();
    
    window.addEventListener('resize', onWindowResize);
}

function setupInputs() {
    const onKey = (code, pressed) => {
        switch(code) {
            case 'KeyW': moveForward = pressed; break;
            case 'KeyA': moveLeft = pressed; break;
            case 'KeyS': moveBackward = pressed; break;
            case 'KeyD': moveRight = pressed; break;
            case 'Space': if(pressed && canJump) { velocity.y = 12; canJump = false; } break;
        }
    };
    document.addEventListener('keydown', (e) => onKey(e.code, true));
    document.addEventListener('keyup', (e) => onKey(e.code, false));
    document.addEventListener('mousedown', shoot);
}

function createWorld() {
    // Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: COLORS.ground }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // River
    const river = new THREE.Mesh(new THREE.PlaneGeometry(300, 30), new THREE.MeshStandardMaterial({ color: 0x2255ff, roughness: 0.1 }));
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, 0.1, -25);
    scene.add(river);

    // Bridge & Rails
    createBlock(0, 0.5, -25, 10, 0.5, 32, 0x8B4513);
    createBlock(4.5, 1.5, -25, 0.5, 1.5, 32, 0x5C4033);
    createBlock(-4.5, 1.5, -25, 0.5, 1.5, 32, 0x5C4033);

    // Environment
    createHouse(-30, -50);
    createHouse(40, -60);
    createHouse(-20, 30);

    for(let i=0; i<60; i++) {
        const x = (Math.random() - 0.5) * 250;
        const z = (Math.random() - 0.5) * 250;
        if(Math.abs(z - -25) > 20 && Math.abs(x) > 8) {
            if(Math.random() > 0.3) createTree(x, z);
            else createRock(x, z);
        }
    }

    for(let i=0; i<15; i++) createCloud();
}

function createBlock(x, y, z, w, h, d, color) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color: color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    mesh.updateMatrixWorld();
    obstacles.push(new THREE.Box3().setFromObject(mesh));
}

function createHouse(x, z) {
    const group = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshStandardMaterial({ color: 0xe0e0e0 }));
    wall.position.y = 3; wall.castShadow = true; wall.receiveShadow = true;
    group.add(wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(10, 5, 4), new THREE.MeshStandardMaterial({ color: 0x800000 }));
    roof.position.y = 8.5; roof.rotation.y = Math.PI/4; roof.castShadow = true;
    group.add(roof);
    group.position.set(x, 0, z);
    scene.add(group);
    const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 3, z), new THREE.Vector3(12, 6, 12));
    obstacles.push(box);
}

function createTree(x, z) {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 4, 6), new THREE.MeshStandardMaterial({ color: 0x5C4033, flatShading: true }));
    trunk.position.y = 2; trunk.castShadow = true;
    group.add(trunk);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 0), new THREE.MeshStandardMaterial({ color: 0x228B22, flatShading: true }));
    leaves.position.y = 5.5; leaves.castShadow = true;
    group.add(leaves);
    group.position.set(x, 0, z);
    scene.add(group);
    obstacles.push(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 2, z), new THREE.Vector3(1, 4, 1)));
}

function createRock(x, z) {
    const geo = new THREE.DodecahedronGeometry(Math.random() * 0.8 + 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x666666, flatShading: true });
    const rock = new THREE.Mesh(geo, mat);
    rock.position.set(x, 0.5, z);
    rock.rotation.set(Math.random(), Math.random(), Math.random());
    rock.castShadow = true;
    scene.add(rock);
}

function createCloud() {
    const cloud = new THREE.Group();
    const chunks = 3 + Math.floor(Math.random() * 3);
    for(let i=0; i<chunks; i++) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), matCloud);
        mesh.position.set(Math.random()*4, Math.random()*2, Math.random()*4);
        cloud.add(mesh);
    }
    cloud.position.set((Math.random()-0.5)*300, 30 + Math.random()*10, (Math.random()-0.5)*300);
    scene.add(cloud);
    clouds.push(cloud);
}

function spawnParticles(pos, color) {
    for(let i=0; i<10; i++) {
        const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
        const mat = new THREE.MeshBasicMaterial({ color: color });
        const p = new THREE.Mesh(geo, mat);
        p.position.copy(pos);
        p.userData = {
            vel: new THREE.Vector3((Math.random()-0.5)*10, Math.random()*10, (Math.random()-0.5)*10),
            life: 1.0
        };
        scene.add(p);
        particles.push(p);
    }
}

function createSoldier() {
    const group = new THREE.Group();
    
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.4), matShirt.clone());
    body.position.y = 1.1; body.castShadow = true; group.add(body);
    
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), matSkin);
    head.position.y = 1.7; head.castShadow = true; group.add(head);
    
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.1), new THREE.MeshBasicMaterial({color:0x000000}));
    eye.position.set(0, 1.7, 0.2); group.add(eye);

    const limbGeo = new THREE.BoxGeometry(0.2, 0.8, 0.2);
    const armL = new THREE.Mesh(limbGeo, matSkin); armL.position.set(-0.5, 1.4, 0); armL.geometry.translate(0,-0.3,0); group.add(armL);
    const armR = new THREE.Mesh(limbGeo, matSkin); armR.position.set(0.5, 1.4, 0); armR.geometry.translate(0,-0.3,0); group.add(armR);
    const legL = new THREE.Mesh(limbGeo, matPants); legL.position.set(-0.25, 0.8, 0); legL.geometry.translate(0,-0.35,0); group.add(legL);
    const legR = new THREE.Mesh(limbGeo, matPants); legR.position.set(0.25, 0.8, 0); legR.geometry.translate(0,-0.35,0); group.add(legR);

    group.userData = { body: body, armL: armL, armR: armR, legL: legL, legR: legR, surrendered: false };
    
    const zPos = -40 - Math.random() * 60;
    const xPos = (Math.random() - 0.5) * 100;
    group.position.set(xPos, 0, zPos);
    
    scene.add(group);
    enemies.push(group);
}

function shoot() {
    if (!controls.isLocked || isGameOver) return;
    
    const crosshair = document.getElementById('crosshair');
    crosshair.style.transform = "translate(-50%, -50%) scale(1.5)";
    setTimeout(() => crosshair.style.transform = "translate(-50%, -50%) scale(1)", 100);

    const b = new THREE.Mesh(new THREE.SphereGeometry(0.15), new THREE.MeshBasicMaterial({color: 0xffff00}));
    b.position.copy(camera.position);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    b.userData = { vel: dir.multiplyScalar(80) };
    bullets.push(b); scene.add(b);
}

function takeDamage() {
    if(isInvincible || playerHealth <= 0 || isGameOver) return;
    
    playerHealth -= 15;
    if(playerHealth < 0) playerHealth = 0;
    
    document.getElementById('health-bar').style.width = playerHealth + "%";
    document.getElementById('hp-text').innerText = playerHealth + "%";
    document.getElementById('damage-overlay').style.opacity = 0.6;
    setTimeout(() => document.getElementById('damage-overlay').style.opacity = 0, 300);

    isInvincible = true;
    setTimeout(() => isInvincible = false, 1000);

    if(playerHealth <= 0) {
        gameOverSequence();
    }
}

function gameOverSequence() {
    isGameOver = true;
    controls.unlock();
    
    document.getElementById('game-over').style.display = 'flex';
    document.getElementById('final-score').innerText = score;
    document.getElementById('ui-container').style.display = 'none';
    document.getElementById('crosshair').style.display = 'none';
}

function checkCollision(pos) {
    const pBox = new THREE.Box3().setFromCenterAndSize(pos, new THREE.Vector3(0.5, 2, 0.5));
    for(let obs of obstacles) {
        if(pBox.intersectsBox(obs)) return true;
    }
    return false;
}

function animate() {
    requestAnimationFrame(animate);
    const time = performance.now();
    const delta = (time - prevTime) / 1000;

    if(controls.isLocked && !isGameOver) {
        // Physics
        velocity.y -= 30 * delta;
        velocity.x -= velocity.x * 10 * delta;
        velocity.z -= velocity.z * 10 * delta;
        
        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize();

        if (moveForward || moveBackward) velocity.z -= direction.z * 100 * delta;
        if (moveLeft || moveRight) velocity.x -= direction.x * 100 * delta;

        controls.moveRight(-velocity.x * delta);
        if(checkCollision(camera.position)) controls.moveRight(velocity.x * delta); 
        
        controls.moveForward(-velocity.z * delta);
        if(checkCollision(camera.position)) controls.moveForward(velocity.z * delta);

        camera.position.y += velocity.y * delta;
        
        // Ground Logic
        let groundY = 0;
        // Bridge Area
        if(camera.position.x > -5 && camera.position.x < 5 && camera.position.z > -41 && camera.position.z < -9) {
            groundY = 0.8;
        } else if(camera.position.z > -40 && camera.position.z < -10) {
            groundY = -10; // River
        }

        if(camera.position.y < camera.userData.height + groundY) {
            if(groundY === -10) {
                if(camera.position.y < -5) takeDamage();
            } else {
                velocity.y = 0;
                camera.position.y = camera.userData.height + groundY;
                canJump = true;
            }
        }

        // Bullets
        for(let i=bullets.length-1; i>=0; i--) {
            const b = bullets[i];
            b.position.add(b.userData.vel.clone().multiplyScalar(delta));
            if(b.position.distanceTo(camera.position) > 150) { scene.remove(b); bullets.splice(i,1); }
        }

        // Particles
        for(let i=particles.length-1; i>=0; i--) {
            const p = particles[i];
            p.userData.life -= delta;
            p.position.add(p.userData.vel.clone().multiplyScalar(delta));
            p.scale.multiplyScalar(0.9);
            if(p.userData.life <= 0) { scene.remove(p); particles.splice(i,1); }
        }

        // Clouds
        clouds.forEach(c => {
            c.position.x += delta * 2;
            if(c.position.x > 150) c.position.x = -150;
        });

        // Enemies
        if(time - lastEnemySpawn > 2000) { createSoldier(); lastEnemySpawn = time; }
        
        enemies.forEach((e, i) => {
            const d = e.userData;
            const dist = e.position.distanceTo(camera.position);

            if(!d.surrendered) {
                e.lookAt(camera.position.x, 0, camera.position.z);
                e.translateZ(4 * delta);
                
                const w = Math.sin(time * 0.015);
                d.armL.rotation.x = w; d.armR.rotation.x = -w;
                d.legL.rotation.x = -w; d.legR.rotation.x = w;

                if(dist < 1.5) takeDamage();
            } else {
                e.lookAt(camera.position.x, 0, camera.position.z);
                d.armL.rotation.z = THREE.MathUtils.lerp(d.armL.rotation.z, Math.PI-0.3, 0.1);
                d.armR.rotation.z = THREE.MathUtils.lerp(d.armR.rotation.z, -(Math.PI-0.3), 0.1);
                d.armL.rotation.x = 0; d.armR.rotation.x = 0;
                d.legL.rotation.x = 0; d.legR.rotation.x = 0;
            }

            const box = new THREE.Box3().setFromObject(e);
            for(let j=bullets.length-1; j>=0; j--) {
                if(box.containsPoint(bullets[j].position)) {
                    scene.remove(bullets[j]); bullets.splice(j,1);
                    
                    if(!d.surrendered) {
                        d.surrendered = true;
                        d.body.material = matSurrender;
                        score += 5;
                    } else {
                        spawnParticles(e.position, 0x880000);
                        scene.remove(e); enemies.splice(i,1);
                        score += 10;
                    }
                    document.getElementById('score').innerText = score;
                    break;
                }
            }
        });
    }

    prevTime = time;
    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}