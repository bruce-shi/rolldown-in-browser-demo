export type TemplateId = 'react-tanstack';

export const TEMPLATES: Record<TemplateId, Record<string, string>> = {
  'react-tanstack': {
    '/package.json': `{
  "name": "react-tanstack",
  "version": "1.0.0",
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "@tanstack/react-router": "^1.99.0",
    "lucide-react": "^0.475.0"
  }
}`,
    '/index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>React + Tanstack Router</title>
  <script src="https://unpkg.com/@tailwindcss/browser@4"></script>
</head>
<body class="bg-gray-50 text-gray-900 min-h-screen">
  <div id="root"></div>
  <script type="module" src="/src/index.tsx"></script>
</body>
</html>`,
    '/src/index.tsx': `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);`,
    '/src/App.tsx': `import React from 'react';
import { RouterProvider, createRouter, createRoute, createRootRoute, createMemoryHistory, Link, Outlet } from '@tanstack/react-router';
import { Home } from './routes/Home';
import { Counter } from './routes/Counter';
import { TodoList } from './routes/TodoList';

const rootRoute = createRootRoute({
  component: () => (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-gray-200">
        <div className="p-6">
          <h1 className="text-xl font-bold tracking-tight text-blue-600">⚡ Rolldown App</h1>
        </div>
        <nav className="flex flex-col gap-1 px-4 mt-2">
          <Link to="/" className="nav-link" activeProps={{ className: 'active' }}>
            <span className="icon">🏠</span> Dashboard
          </Link>
          <Link to="/counter" className="nav-link" activeProps={{ className: 'active' }}>
            <span className="icon">🔢</span> Counter
          </Link>
          <Link to="/todo" className="nav-link" activeProps={{ className: 'active' }}>
            <span className="icon">✓</span> Todo List
          </Link>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-auto p-8">
        <Outlet />
      </main>

      <style>{\`
        .nav-link {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.75rem 1rem;
          color: #4b5563;
          border-radius: 0.5rem;
          font-weight: 500;
          transition: all 0.2s;
        }
        .nav-link:hover {
          background-color: #f3f4f6;
          color: #111827;
        }
        .nav-link.active {
          background-color: #eff6ff;
          color: #2563eb;
        }
        .icon {
          font-size: 1.25rem;
        }
      \`}</style>
    </div>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Home,
});

const counterRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/counter',
  component: Counter,
});

const todoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/todo',
  component: TodoList,
});

const routeTree = rootRoute.addChildren([indexRoute, counterRoute, todoRoute]);

const memoryHistory = createMemoryHistory({
  initialEntries: ['/']
});

const router = createRouter({ routeTree, history: memoryHistory });

export default function App() {
  return <RouterProvider router={router} />;
}`,
    '/src/routes/Home.tsx': `import React from 'react';

export function Home() {
  return (
    <div className="max-w-2xl">
      <h2 className="text-3xl font-bold text-gray-900 mb-6">Welcome! 👋</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 space-y-4">
        <p className="text-lg text-gray-600">
          This is a full-featured React template powered by <strong>TanStack Router</strong> and styled with <strong>Tailwind CSS</strong>.
        </p>
        <p className="text-gray-600">
          All your files are actively bundled natively in your browser using <a href="https://rolldown.rs" target="_blank" rel="noopener" className="text-blue-500 hover:underline">Rolldown</a> WASM.
        </p>
        <div className="mt-8 pt-6 border-t border-gray-100 grid grid-cols-2 gap-4">
           <div className="p-4 bg-gray-50 rounded-lg">
             <h3 className="font-semibold text-gray-800 mb-1">Extracted Routes</h3>
             <p className="text-sm text-gray-500">Checkout the /src/routes directory for modular code!</p>
           </div>
           <div className="p-4 bg-blue-50 rounded-lg">
             <h3 className="font-semibold text-blue-800 mb-1">Instant HMR</h3>
             <p className="text-sm text-blue-600">Try modifying files on the left and see instant changes.</p>
           </div>
        </div>
      </div>
    </div>
  );
}`,
    '/src/routes/Counter.tsx': `import React, { useState } from 'react';

export function Counter() {
  const [count, setCount] = useState(0);
  
  return (
    <div className="max-w-md">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Interactive Counter</h2>
      
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center space-y-6">
        <div className="text-6xl font-black text-blue-600 tracking-tighter">
          {count}
        </div>
        
        <div className="flex justify-center gap-4">
          <button 
            onClick={() => setCount(c => c - 1)}
            className="w-12 h-12 flex items-center justify-center bg-gray-100 text-gray-700 font-bold rounded-full hover:bg-gray-200 transition active:scale-95"
          >
            -
          </button>
          <button 
            onClick={() => setCount(0)}
            className="px-6 py-2 bg-gray-50 text-gray-600 font-medium rounded-full hover:bg-gray-100 transition active:scale-95"
          >
            Reset
          </button>
          <button 
            onClick={() => setCount(c => c + 1)}
            className="w-12 h-12 flex items-center justify-center bg-blue-500 text-white font-bold rounded-full hover:bg-blue-600 shadow-md hover:shadow-lg transition active:scale-95"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}`,
    '/src/routes/TodoList.tsx': `import React, { useState } from 'react';

interface Todo {
  id: number;
  text: string;
  completed: boolean;
}

export function TodoList() {
  const [todos, setTodos] = useState<Todo[]>([
    { id: 1, text: 'Learn Rolldown', completed: true },
    { id: 2, text: 'Build browser IDE', completed: false },
    { id: 3, text: 'Ship to production', completed: false },
  ]);
  const [input, setInput] = useState('');

  const addTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setTodos([...todos, { id: Date.now(), text: input, completed: false }]);
    setInput('');
  };

  const toggleTodo = (id: number) => {
    setTodos(todos.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };
  
  const deleteTodo = (id: number) => {
    setTodos(todos.filter(t => t.id !== id));
  };

  const completedCount = todos.filter(t => t.completed).length;

  return (
    <div className="max-w-xl mx-auto py-4">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-3xl font-bold text-gray-900">Tasks</h2>
        <span className="px-3 py-1 bg-blue-100 text-blue-700 font-semibold rounded-full text-sm">
          {completedCount} / {todos.length} done
        </span>
      </div>
      
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <form onSubmit={addTodo} className="p-4 border-b border-gray-100 flex gap-3 bg-gray-50/50">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="What needs to be done?"
            className="flex-1 px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow"
          />
          <button 
            type="submit"
            disabled={!input.trim()}
            className="px-6 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Add
          </button>
        </form>

        <ul className="divide-y divide-gray-100">
          {todos.length === 0 ? (
            <li className="p-8 text-center text-gray-500">No tasks yet. Add one above!</li>
          ) : (
             todos.map(todo => (
              <li key={todo.id} className="group flex items-center justify-between p-4 hover:bg-gray-50 transition-colors">
                <label className="flex items-center gap-4 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={todo.completed}
                    onChange={() => toggleTodo(todo.id)}
                    className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className={\`text-lg transition-colors \${todo.completed ? 'text-gray-400 line-through' : 'text-gray-700'}\`}>
                    {todo.text}
                  </span>
                </label>
                <button
                  onClick={() => deleteTodo(todo.id)}
                  className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-all"
                  aria-label="Delete todo"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}`
  }
};
