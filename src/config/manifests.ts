export type EcosystemDescriptor = {
  ecosystem: string;
  manifests: string[];
  lockfiles: string[];
  runtimeFiles: string[];
};

export const ECOSYSTEMS: EcosystemDescriptor[] = [
  {
    ecosystem: "Node.js",
    manifests: ["package.json"],
    lockfiles: ["pnpm-lock.yaml", "package-lock.json", "yarn.lock", "bun.lock", "bun.lockb"],
    runtimeFiles: [".nvmrc", ".node-version", ".tool-versions", "volta.json"]
  },
  {
    ecosystem: "Python",
    manifests: ["pyproject.toml", "requirements.txt", "setup.py", "setup.cfg", "Pipfile"],
    lockfiles: ["poetry.lock", "uv.lock", "Pipfile.lock", "requirements.lock"],
    runtimeFiles: [".python-version", "runtime.txt"]
  },
  {
    ecosystem: "Java",
    manifests: ["pom.xml", "build.gradle", "build.gradle.kts"],
    lockfiles: ["gradle.lockfile", "gradle-wrapper.properties"],
    runtimeFiles: [".java-version", ".sdkmanrc"]
  },
  {
    ecosystem: "Go",
    manifests: ["go.mod"],
    lockfiles: ["go.sum"],
    runtimeFiles: [".go-version"]
  },
  {
    ecosystem: "Rust",
    manifests: ["Cargo.toml"],
    lockfiles: ["Cargo.lock"],
    runtimeFiles: ["rust-toolchain", "rust-toolchain.toml"]
  },
  {
    ecosystem: "PHP",
    manifests: ["composer.json"],
    lockfiles: ["composer.lock"],
    runtimeFiles: [".php-version"]
  },
  {
    ecosystem: "Ruby",
    manifests: ["Gemfile", "*.gemspec"],
    lockfiles: ["Gemfile.lock"],
    runtimeFiles: [".ruby-version"]
  },
  {
    ecosystem: ".NET",
    manifests: ["*.csproj", "*.fsproj", "*.sln", "Directory.Packages.props"],
    lockfiles: ["packages.lock.json"],
    runtimeFiles: ["global.json"]
  }
];
