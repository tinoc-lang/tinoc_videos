import { makeProject } from '@revideo/core';
import './global.css';
import longRunner from './scenes/longRunner?scene';

export default makeProject({
  scenes: [longRunner],
  settings: {
    shared: {
      size: { x: 1920, y: 1080 },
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
