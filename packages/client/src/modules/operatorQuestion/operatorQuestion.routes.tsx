import { Route } from 'react-router';
import { operatorQuestionCapabilities as caps } from '@app/shared/operatorQuestion/operatorQuestion.capabilities.js';
import { Guarded } from '../auth/Guarded.js';
import { OperatorQuestionList } from './OperatorQuestionList.js';
import { OperatorQuestionForm } from './OperatorQuestionForm.js';
import { OperatorQuestionView } from './OperatorQuestionView.js';

// Owned route list — hodor sync spreads it into routes.gen.tsx, which the
// app shell renders inside <Routes>. Add module routes here.
//
// Each screen is gated on the capability the router enforces for what it
// does. Client gating is UX, not enforcement: it keeps a refusal from
// arriving as "could not load". The API check is what actually protects
// the data. Grants are per role — a newly generated model is granted to
// nobody until someone says so in the role admin.

const denied = <p>Not authorized.</p>;

export const operatorQuestionRoutes = [
  <Route
    key="operatorQuestions"
    path="/operatorQuestions"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <OperatorQuestionList />
      </Guarded>
    }
  />,
  <Route
    key="operatorQuestions-new"
    path="/operatorQuestions/new"
    element={
      <Guarded cap={caps.create} fallback={denied}>
        <OperatorQuestionForm />
      </Guarded>
    }
  />,
  <Route
    key="operatorQuestions-view"
    path="/operatorQuestions/:id"
    element={
      <Guarded cap={caps.read} fallback={denied}>
        <OperatorQuestionView />
      </Guarded>
    }
  />,
  <Route
    key="operatorQuestions-edit"
    path="/operatorQuestions/:id/edit"
    element={
      <Guarded cap={caps.update} fallback={denied}>
        <OperatorQuestionForm />
      </Guarded>
    }
  />,
];
