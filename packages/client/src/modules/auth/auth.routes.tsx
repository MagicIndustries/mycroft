import { Route } from 'react-router';
import { Login } from './Login.js';
import { Forgot } from './Forgot.js';
import { Reset } from './Reset.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. All three are unguarded by design.

export const authRoutes = [
  <Route key="login" path="/login" element={<Login />} />,
  <Route key="forgot" path="/forgot" element={<Forgot />} />,
  <Route key="reset" path="/reset" element={<Reset />} />,
];
