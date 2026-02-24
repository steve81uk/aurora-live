import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

export function useScreenShake(intensity: number = 0) {
  const { camera } = useThree();
  const originalPos = useRef(camera.position.clone());
  useFrame(() => {
    if (intensity > 0) {
      camera.position.x = originalPos.current.x + (Math.random() - 0.5) * intensity;
      camera.position.y = originalPos.current.y + (Math.random() - 0.5) * intensity;
      camera.position.z = originalPos.current.z + (Math.random() - 0.5) * intensity;
    } else {
      camera.position.copy(originalPos.current);
    }
  });
}