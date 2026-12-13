# Ansible

Brings machines to a known state: the boxes Hodor apps run on, CI runners, and
(later) machines that run agent sessions. It does not release apps; that is
the `releaseScript` way of deploying. Cloud resources stay in OpenTofu.

Mycroft runs these through a deploy target whose adapter is `ansible`. By hand:

    export PATH=~/.mycroft/tools/bin:$PATH
    cd ops/ansible
    ansible-playbook playbooks/app-box.yml --limit core_test --check --diff

| Playbook | For | Tried on |
|---|---|---|
| `playbooks/app-box.yml` | Docker and the app folder on a Hodor app's box | a local Ubuntu 24.04 machine, twice (second run changed nothing). Not yet run against the real boxes. |
| `playbooks/ci-runner.yml` | Docker, Node 22, pnpm and a GitHub Actions runner | the same machine, without registering the runner. Registration is untried. |

Only `ansible.builtin` modules are used, so `ansible-core` alone is enough.

No secret is written here. A runner's registration token and any login key are
given to a run by Mycroft from its secrets store.

`inventories/emagineer.yml` assumes the boxes' login user is `ubuntu`; the
deploy workflows take it from a GitHub secret, so confirm it before a real run.
`inventories/personal.yml` is empty until its machines are named.
