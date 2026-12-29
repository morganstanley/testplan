"""Browser sign-in for an interactive Testplan session."""

import hmac
import re

try:
    from flask import (
        Response,
        redirect,
        render_template_string,
        request,
        session,
        url_for,
    )
    from flask.typing import ResponseReturnValue
except ImportError as exc:
    raise RuntimeError(
        "Interactive sign-in requires Testplan's `interactive` extra."
    ) from exc


def token_matches(value: str, token: str) -> bool:
    """Compare the supplied credential without assuming ASCII input."""
    return bool(value) and hmac.compare_digest(value.encode(), token.encode())


def _redirect_to_report() -> ResponseReturnValue:
    """Return to the local report using only Base64URL IDs and expand."""
    subpath = (request.view_args or {}).get("subpath")
    if subpath and not re.fullmatch(
        r"[\w-]+(?:/[\w-]+)*/?", subpath, re.ASCII
    ):
        subpath = None
    expand = request.args.get("expand")
    if expand not in ("true", "false"):
        expand = None
    target = url_for(
        "interactive", subpath=subpath, expand=expand, _external=False
    )
    return redirect(target, code=303)


def login_page(token: str) -> ResponseReturnValue:
    """Sign in and return to the original report, including any deep link."""
    submitted = request.method == "POST"
    if submitted and token_matches(request.form.get("token", ""), token):
        session.clear()
        session["authenticated"] = True
        return _redirect_to_report()

    response = Response(
        render_template_string(_LOGIN_FORM, invalid=submitted),
        status=401 if submitted else 200,
        mimetype="text/html",
    )
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; style-src 'unsafe-inline'; "
        "form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
    )
    return response


_LOGIN_FORM = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sign in to Testplan</title>
  <style>
    * { box-sizing: border-box }
    body { margin: 0; min-height: 100vh; padding: 1rem; display: grid;
           place-items: center; color: #172b42; background: #f3f6fa;
           font: 1rem/1.5 system-ui, sans-serif }
    main { width: min(100%, 26rem); padding: 2rem; background: white;
           border: 1px solid #d6e0eb; border-radius: .75rem;
           box-shadow: 0 8px 32px #152a4310 }
    h1 { margin: 0; font-size: 1.45rem; letter-spacing: -.025em }
    p { color: #485e74; margin: .5rem 0 1.5rem }
    label { font-weight: 600; font-size: .9rem }
    input, button { width: 100%; font: inherit; border-radius: .35rem;
                    padding: .65rem .8rem }
    input { border: 1px solid #899bad; margin-top: .35rem }
    :focus-visible { outline: 2px solid #1866ae; outline-offset: 2px }
    button { background: #125594; color: white; font-weight: 600;
             cursor: pointer; border: 0; margin-top: 1.25rem }
    button:hover { background: #0a4177 }
    [role=alert] { color: #b42318; margin: .6rem 0 0; font-size: .9rem }
  </style>
</head>
<body>
  <main>
    <h1>Testplan Interactive</h1>
    <p>Enter the token printed in the terminal where you started Testplan.</p>
    <form method="post">
      <label for="token">Session token</label>
      <input id="token" name="token" type="password" autocomplete="off"
             required autofocus>
      {% if invalid %}
      <p role="alert">Invalid token. Check the current session and try again.</p>
      {% endif %}
      <button type="submit">Sign in</button>
    </form>
  </main>
</body>
</html>
"""
