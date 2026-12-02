import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FloatingNoteWindow } from './components/FloatingNoteWindow.tsx';
import './index.css';

const params = new URLSearchParams(window.location.search);
const floatingNoteId = params.get('floatingNoteId');
const floatingUserId = params.get('userId') || '';

createRoot(document.getElementById('root')!).render(
  floatingNoteId ? (
    <FloatingNoteWindow noteId={floatingNoteId} userId={floatingUserId} />
  ) : (
    <App />
  )
);
