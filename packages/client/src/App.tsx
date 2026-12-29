import type { ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import {
  Activity,
  Gavel,
  GitMerge,
  ShieldAlert,
  Tags,
  ShieldQuestion,
  Rocket,
  Target,
  GitPullRequestArrow,
  Building2,
  Layers,
  Plug,
  Cpu,
  FolderGit2,
  Gauge,
  FolderTree,
  KeyRound,
  ArrowLeftRight,
  BookText,
  Cable,
  MessagesSquare,
  ScrollText,
  Settings,
  ShieldCheck,
  Split,
  SquareTerminal,
  ListOrdered,
  Scale,
  Users,
  Wallet,
} from 'lucide-react';
import { NeedsCount } from './modules/agentSession/NeedsCount.js';
import { agentSessionCapabilities } from '@app/shared/agentSession/agentSession.capabilities.js';
import { modelOptionCapabilities } from '@app/shared/modelOption/modelOption.capabilities.js';
import { projectCapabilities } from '@app/shared/project/project.capabilities.js';
import { projectFolderCapabilities } from '@app/shared/projectFolder/projectFolder.capabilities.js';
import { secretCapabilities } from '@app/shared/secret/secret.capabilities.js';
import { connectionCapabilities } from '@app/shared/connection/connection.capabilities.js';
import { workRequestCapabilities } from '@app/shared/workRequest/workRequest.capabilities.js';
import { instructionPartCapabilities } from '@app/shared/instructionPart/instructionPart.capabilities.js';
import { routeDecisionCapabilities } from '@app/shared/routeDecision/routeDecision.capabilities.js';
import { busMessageCapabilities } from '@app/shared/busMessage/busMessage.capabilities.js';
import { roleCapabilities } from '@app/shared/role/role.capabilities.js';
import { sessionEventCapabilities } from '@app/shared/sessionEvent/sessionEvent.capabilities.js';
import { userCapabilities } from '@app/shared/user/user.capabilities.js';
import { organisationCapabilities } from '@app/shared/organisation/organisation.capabilities.js';
import { serviceCapabilities } from '@app/shared/service/service.capabilities.js';
import { environmentCapabilities } from '@app/shared/environment/environment.capabilities.js';
import { partProposalCapabilities } from '@app/shared/partProposal/partProposal.capabilities.js';
import { deploymentCapabilities } from '@app/shared/deployment/deployment.capabilities.js';
import { deployTargetCapabilities } from '@app/shared/deployTarget/deployTarget.capabilities.js';
import { decisionCapabilities } from '@app/shared/decision/decision.capabilities.js';
import { termCapabilities } from '@app/shared/term/term.capabilities.js';
import { projectAreaCapabilities } from '@app/shared/projectArea/projectArea.capabilities.js';
import { riskCheckCapabilities } from '@app/shared/riskCheck/riskCheck.capabilities.js';
import { riskRuleCapabilities } from '@app/shared/riskRule/riskRule.capabilities.js';
import { workLimitCapabilities } from '@app/shared/workLimit/workLimit.capabilities.js';
import { accountCapabilities } from '@app/shared/account/account.capabilities.js';
import { modelTrialCapabilities } from '@app/shared/modelTrial/modelTrial.capabilities.js';
import { ownCallCapabilities } from '@app/shared/ownCall/ownCall.capabilities.js';
import { nodeLoadCapabilities } from '@app/shared/nodeLoad/nodeLoad.capabilities.js';
import { modelPreferenceCapabilities } from '@app/shared/modelPreference/modelPreference.capabilities.js';
import { quotaReadingCapabilities } from '@app/shared/quotaReading/quotaReading.capabilities.js';
import { mergeConflictCapabilities } from '@app/shared/mergeConflict/mergeConflict.capabilities.js';
import { threadCapabilities } from '@app/shared/thread/thread.capabilities.js';
import { useAuth } from './auth.js';
import { useActor } from './modules/auth/Guarded.js';
import { moduleRoutes } from './routes.gen.js';
import { AdminShell, type NavItem } from './ui/AdminShell.js';
import { ThemeSwitcher } from './ui/ThemeSwitcher.js';
import { Toasts } from './ui/Toasts.js';
import { UserMenu } from './ui/UserMenu.js';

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

// Screens that fill the window and so render outside the admin shell, but
// only for someone signed in. The console is the first.
const FULL_PATHS = new Set(['/console', '/console/tree']);
const isFull = (route: ReactElement<{ path?: string }>) => FULL_PATHS.has(route.props.path ?? '');

// Every item names the capability that opens it, so the rail never offers a
// screen the person cannot enter.
const NAV: NavItem[] = [
  {
    to: '/console',
    label: 'Console',
    group: 'Console',
    icon: SquareTerminal,
    cap: threadCapabilities.read,
  },
  {
    to: '/sessions',
    label: 'Sessions',
    group: 'Console',
    icon: Activity,
    cap: agentSessionCapabilities.read,
  },
  {
    to: '/projects',
    label: 'Projects',
    group: 'Console',
    icon: FolderGit2,
    cap: projectCapabilities.read,
  },
  {
    to: '/projectFolders',
    label: 'Project folders',
    group: 'Console',
    icon: FolderTree,
    cap: projectFolderCapabilities.read,
  },
  {
    to: '/modelOptions',
    label: 'Models',
    group: 'Console',
    icon: Cpu,
    cap: modelOptionCapabilities.read,
  },
  {
    to: '/secrets',
    label: 'Secrets',
    group: 'Console',
    icon: KeyRound,
    cap: secretCapabilities.read,
  },
  {
    to: '/connections',
    label: 'Connections',
    group: 'Console',
    icon: Cable,
    cap: connectionCapabilities.read,
  },
  {
    to: '/workRequests',
    label: 'Work requests',
    group: 'Console',
    icon: ArrowLeftRight,
    cap: workRequestCapabilities.read,
  },
  {
    to: '/instructionParts',
    label: 'Instructions',
    group: 'Console',
    icon: BookText,
    cap: instructionPartCapabilities.read,
  },
  {
    to: '/deployments',
    label: 'Deployments',
    group: 'Console',
    icon: Rocket,
    cap: deploymentCapabilities.read,
  },
  {
    to: '/decisions',
    label: 'Decisions',
    group: 'Console',
    icon: Gavel,
    cap: decisionCapabilities.read,
  },
  {
    to: '/mergeConflicts',
    label: 'Merge conflicts',
    group: 'Console',
    icon: GitMerge,
    cap: mergeConflictCapabilities.read,
  },
  {
    to: '/riskRules',
    label: 'Risk rules',
    group: 'Console',
    icon: ShieldAlert,
    cap: riskRuleCapabilities.read,
  },
  {
    to: '/workLimits',
    label: 'Work limits',
    group: 'Console',
    icon: Gauge,
    cap: workLimitCapabilities.read,
  },
  {
    to: '/modelPreferences',
    label: 'Model preferences',
    group: 'Console',
    icon: ListOrdered,
    cap: modelPreferenceCapabilities.read,
  },
  {
    to: '/modelTrials',
    label: 'Model comparison',
    group: 'Console',
    icon: Scale,
    cap: modelTrialCapabilities.read,
  },
  {
    to: '/ownCalls',
    label: "Mycroft's own model calls",
    group: 'Console',
    icon: Scale,
    cap: ownCallCapabilities.read,
  },
  {
    to: '/accounts',
    label: 'Accounts',
    group: 'Console',
    icon: Wallet,
    cap: accountCapabilities.read,
  },
  {
    to: '/quotaReadings',
    label: 'Quota readings',
    group: 'Records',
    icon: Gauge,
    cap: quotaReadingCapabilities.read,
  },
  {
    to: '/nodeLoads',
    label: 'Node load readings',
    group: 'Records',
    icon: Cpu,
    cap: nodeLoadCapabilities.read,
  },
  {
    to: '/riskChecks',
    label: 'Risk checks',
    group: 'Console',
    icon: ShieldQuestion,
    cap: riskCheckCapabilities.read,
  },
  {
    to: '/terms',
    label: 'Terms',
    group: 'Console',
    icon: Tags,
    cap: termCapabilities.read,
  },
  {
    to: '/projectAreas',
    label: 'Project areas',
    group: 'Console',
    icon: FolderTree,
    cap: projectAreaCapabilities.read,
  },
  {
    to: '/partProposals',
    label: 'Proposed changes',
    group: 'Console',
    icon: GitPullRequestArrow,
    cap: partProposalCapabilities.read,
  },
  { to: '/settings', label: 'Your settings', group: 'Console', icon: Settings },
  {
    to: '/routeDecisions',
    label: 'Routing decisions',
    group: 'Records',
    icon: Split,
    cap: routeDecisionCapabilities.read,
  },
  {
    to: '/busMessages',
    label: 'Bus messages',
    group: 'Records',
    icon: MessagesSquare,
    cap: busMessageCapabilities.read,
  },
  {
    to: '/sessionEvents',
    label: 'Event log',
    group: 'Records',
    icon: ScrollText,
    cap: sessionEventCapabilities.read,
  },
  {
    to: '/deployTargets',
    label: 'Deploy targets',
    group: 'Admin',
    icon: Target,
    cap: deployTargetCapabilities.read,
  },
  {
    to: '/organisations',
    label: 'Organisations',
    group: 'Admin',
    icon: Building2,
    cap: organisationCapabilities.read,
  },
  {
    to: '/services',
    label: 'Services',
    group: 'Admin',
    icon: Plug,
    cap: serviceCapabilities.read,
  },
  {
    to: '/environments',
    label: 'Environments',
    group: 'Admin',
    icon: Layers,
    cap: environmentCapabilities.read,
  },
  { to: '/users', label: 'Users', group: 'Admin', icon: Users, cap: userCapabilities.read },
  {
    to: '/roles',
    label: 'Roles',
    group: 'Admin',
    icon: ShieldCheck,
    cap: roleCapabilities.read,
  },
];

function Shell() {
  const token = useAuth((s) => s.token);
  const actor = useActor();
  if (token === null) return <Navigate to="/login" replace />;
  return (
    <AdminShell
      items={NAV}
      brand={
        <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          Mycroft
        </span>
      }
      palette
      can={(cap) => actor !== null && (actor.all || actor.capabilities.includes(cap))}
      // Signed in, actor not back yet: render the rail unfiltered rather than
      // emptying it and popping every item back in.
      capsPending={actor === null}
      header={
        <>
          <NeedsCount />
          <ThemeSwitcher />
          <UserMenu
            {...(actor?.email ? { label: actor.email } : {})}
            onSignOut={() => useAuth.getState().setToken(null)}
          />
        </>
      }
    >
      <Outlet />
    </AdminShell>
  );
}

function SignedIn() {
  const token = useAuth((s) => s.token);
  return token === null ? <Navigate to="/login" replace /> : <Outlet />;
}

export function App() {
  const publicRoutes = moduleRoutes.filter(isPublic);
  const fullRoutes = moduleRoutes.filter(isFull);
  const guardedRoutes = moduleRoutes.filter((route) => !isPublic(route) && !isFull(route));
  return (
    <>
      <Routes>
        {publicRoutes}
        <Route element={<SignedIn />}>{fullRoutes}</Route>
        <Route element={<Shell />}>
          {guardedRoutes}
          <Route path="/" element={<Navigate to="/console" replace />} />
        </Route>
      </Routes>
      {/* Mounted once, beside the routes, so the sign-in screens get feedback too. */}
      <Toasts />
    </>
  );
}
