import { makeProject } from '@revideo/core';
import './global.css';
import shortRunner from './scenes/shortRunner?scene';

export default makeProject({
  scenes: [shortRunner],
  settings: {
    shared: {
      size: { x: 1080, y: 1920 },
    },
    rendering: {
      fps: 60,
    },
    preview: {
      fps: 60,
    },
  },
  variables: {
    renderDataJson: '',
  },
});
