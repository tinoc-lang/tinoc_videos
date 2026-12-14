import { makeProject } from '@revideo/core';
import shortRunner from './scenes/shortRunner?scene';

export default makeProject({
  scenes: [shortRunner],
  variables: {
    renderDataJson: '',
  },
});
