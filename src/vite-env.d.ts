/// <reference types="vite/client" />

declare module '*?scene' {
  import type { FullSceneDescription } from '@revideo/core';
  const scene: FullSceneDescription;
  export default scene;
}
