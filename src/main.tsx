import { render } from 'preact';

// Placeholder until the screens are built (build step 2).
function App() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '24px' }}>
      <h1>Pairadise</h1>
      <p>Pair perfectly. Screens are coming in the next step.</p>
    </main>
  );
}

render(<App />, document.getElementById('app')!);
