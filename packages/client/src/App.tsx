import type { ReactElement } from 'react';
import { Route, Routes } from 'react-router';
import { Home } from './pages/Home.js';
import { moduleRoutes } from './routes.gen.js';

// Route table for the app shell. Model modules land via routes.gen.tsx
// (hodor sync — no manual edit); block pages register here per the block
// README's client step.
//
// ## Why this is partitioned before there is anything to partition
//
// A generated model's screens arrive through `moduleRoutes` and nowhere else,
// so anything that stops spreading that list makes every FUTURE model
// invisible — silently, with `hodor add model` reporting success, sync
// reporting the indexes current, and every gate green. That has happened: six
// models wired into a file nothing read, found by clicking.
//
// It happens at one moment in an app's life — when an authenticated shell
// arrives and the auth screens have to render OUTSIDE it while everything
// else renders inside. A flat spread cannot express that, so the app
// hand-lists its modules instead, and from then on new models land in a list
// nobody reads.
//
// The split below costs nothing today and means that moment is a WRAP rather
// than a rewrite: add the shell route, move the guarded list inside it, and
// generated screens keep arriving on their own.
//
//   <Routes>
//     {publicRoutes}
//     <Route element={<AdminLayout />}>{guardedRoutes}</Route>
//   </Routes>
//
// PUBLIC_PATHS is seeded with the identity block's screens because those are
// the ones that must stay outside a shell. Add your own as you add them.
const PUBLIC_PATHS = new Set(['/login', '/forgot', '/reset']);
const isPublic = (route: ReactElement<{ path?: string }>) =>
  PUBLIC_PATHS.has(route.props.path ?? '');

export function App() {
  const publicRoutes = moduleRoutes.filter(isPublic);
  const guardedRoutes = moduleRoutes.filter((route) => !isPublic(route));
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {publicRoutes}
      {guardedRoutes}
    </Routes>
  );
}
