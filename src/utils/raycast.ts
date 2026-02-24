import { Raycaster, Vector2, Camera, Object3D } from 'three';

// perform hit test against a list of objects with bounding spheres
const raycaster = new Raycaster();
const pointer = new Vector2();

export function hitTest(
  event: MouseEvent | { clientX: number; clientY: number },
  camera: Camera,
  domElement: HTMLElement,
  objects: Object3D[]
) {
  const rect = domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const intersects = raycaster.intersectObjects(objects, true);
  if (intersects.length > 0) {
    return intersects[0].object.userData;
  }
  return null;
}
