# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration stores nothing under `/data`. The user name and password of the
Kerberos agents are kept by Gladys in the integration configuration; the
container holds them in memory only, sends them to `/api/login` of each agent
address of the configuration, keeps the token the agent returns in memory, and
never writes the password nor the token in a log line or a message. Over plain
HTTP they travel in clear text: put the agents behind HTTPS if the network
between Gladys and them is not trusted. When the user allows it, turning the
recordings off reads the agent's whole configuration (including its own
secrets, such as storage keys) and writes it back unchanged but for that
setting; it is held in memory for that request only. The integration only talks
to those addresses, on the local network, and opens no port.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and Kerberos.io Agent and the cameras it records.
