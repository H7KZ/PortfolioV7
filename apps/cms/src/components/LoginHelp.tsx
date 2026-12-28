/** Stands in for the link "Forgot password?", which custom.scss hides: without a mail server Payload would promise a mail that never comes. */
export function LoginHelp() {
	return (
		<p>
			Forgot the password? This CMS sends no e-mail. The steps are in the repository, docs/runbooks/v7-content-seed.md, under "Reset an admin password".
		</p>
	)
}
