// sort-imports-ignore
import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';

import './global.css';
import './styles/theme.css';
import './styles/token.css';

import App from './App';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
