import { render } from 'preact';
import { Options } from '../../options/Options';

const root = document.getElementById('app');
if (root) {
  render(<Options />, root);
}
