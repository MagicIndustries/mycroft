import { Route } from 'react-router';
import { noticeCapabilities as caps } from '@app/shared/notice/notice.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { NoticeList } from './NoticeList.js';
import { NoticeForm } from './NoticeForm.js';
import { NoticeView } from './NoticeView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const noticeRoutes = [
  <Route
    key="notices"
    path="/notices"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <NoticeList />
      </Guarded>
    }
  />,
  <Route
    key="notices-new"
    path="/notices/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <NoticeForm />
      </Guarded>
    }
  />,
  <Route
    key="notices-view"
    path="/notices/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <NoticeView />
      </Guarded>
    }
  />,
  <Route
    key="notices-edit"
    path="/notices/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <NoticeForm />
      </Guarded>
    }
  />,
];
