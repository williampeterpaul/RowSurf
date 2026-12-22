const SECRET =
  /\.env\b|credentials\.json|secrets?\.json|\.pem\b|\.key\b|id_rsa|id_ed25519/i;

let raw = '';

process.stdin.on('data', (chunk) => (raw += chunk));

process.stdin.on('end', () => {
  const input = JSON.parse(raw || '{}');

  const said = (input.command ?? input.file_path ?? '').replace(
    /\.env\.(example|sample|template)/gi,
    ''
  );

  process.stdout.write(
    JSON.stringify(
      SECRET.test(said)
        ? {
            continue: true,
            permission: 'deny',
            user_message: 'Blocked: touches a secrets file.',
            agent_message:
              'Blocked by a hook. Read configuration from source instead, and ask for any value you actually need.'
          }
        : { continue: true, permission: 'allow' }
    )
  );
});
