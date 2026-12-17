# Security policy

payoutrix-core is a zero-dependency calculation library. It makes no network
calls, stores no data and never asks for broker or prop-firm credentials.
Any tool claiming to be payoutrix-core that asks for your account password
is not this project.

If you find a calculation error, that is a correctness bug with real money
attached — please open an issue with the inputs, the output you got and the
output you expected (with your hand arithmetic). For anything you believe is
sensitive, contact the maintainer privately through GitHub before posting
details publicly.
