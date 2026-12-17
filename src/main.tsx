import { render } from 'preact';
import { App } from './app';
import { browserStorage } from './storage/storage';
import './styles.css';

render(<App storage={browserStorage()} />, document.getElementById('app')!);
