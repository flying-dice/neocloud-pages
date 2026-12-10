return {
	package = { name = "pages", version = "0.1.0-alpha.2" },
	neoc = {
		runtime = "0.4.0-alpha.2",
		entry = "main.luau",
		allow = { "hyper" },
		targets = { "linux_x64" },
	},
}
