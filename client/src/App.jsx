import { createBrowserRouter, RouterProvider } from 'react-router';

import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import IncidentDetail from './pages/IncidentDetail.jsx';
import NewIncident from './pages/NewIncident.jsx';
import NotFound from './pages/NotFound.jsx';

// React Router (library, data mode). Data loading stays in components via useApi for now.
const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'incidents/new', element: <NewIncident /> },
      { path: 'incidents/:id', element: <IncidentDetail /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
