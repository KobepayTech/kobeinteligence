# frozen_string_literal: true

require_relative "lib/kobeinteligence/version"

Gem::Specification.new do |spec|
  spec.name = "kobeinteligence"
  spec.version = KobeInteligence::VERSION
  spec.summary = "Official Ruby SDK for the Kobe Inteligence global-intelligence API"
  spec.description = "Country briefs, risk scores, conflict/cyber/market/news feeds, and MCP tools " \
                     "from the Kobe Inteligence global-intelligence API without writing an HTTP " \
                     "integration. Stdlib-only (Net::HTTP), MCP-first — the same design as the " \
                     "official kobeinteligence npm CLI."
  spec.authors = ["Kobe Inteligence"]
  spec.license = "MIT"

  # The homepage is how agents (and agent-readiness scanners) verify this gem
  # is the product's official SDK — keep it on the product domain.
  spec.homepage = "https://kobeinteligence.app"
  spec.metadata = {
    "homepage_uri" => "https://kobeinteligence.app",
    "documentation_uri" => "https://www.kobeinteligence.app/docs/sdks",
    "source_code_uri" => "https://github.com/koala73/kobeinteligence/tree/main/sdk/ruby",
    "bug_tracker_uri" => "https://github.com/koala73/kobeinteligence/issues",
    "rubygems_mfa_required" => "true",
  }

  spec.files = Dir["lib/**/*.rb"] + ["README.md", "LICENSE"]
  spec.require_paths = ["lib"]
  spec.required_ruby_version = ">= 2.6"
end
