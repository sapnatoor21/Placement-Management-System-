export const CODING_LANGUAGES = [
  { id: 'python', label: 'Python 3.14', compilerId: 'python-3.14', judge0Id: 71, monaco: 'python', ext: 'py', core: true },
  { id: 'java', label: 'Java (OpenJDK 25)', compilerId: 'openjdk-25', judge0Id: 62, monaco: 'java', ext: 'java', core: true },
  { id: 'c', label: 'C (GCC 15)', compilerId: 'gcc-15', judge0Id: 50, monaco: 'c', ext: 'c', core: true },
  { id: 'cpp', label: 'C++ (G++ 15)', compilerId: 'g++-15', judge0Id: 54, monaco: 'cpp', ext: 'cpp', core: true },
  { id: 'javascript', label: 'JavaScript (Node.js 24)', compilerId: 'nodejs-24', judge0Id: 97, monaco: 'javascript', ext: 'js', core: true },
  { id: 'typescript', label: 'TypeScript (Deno)', compilerId: 'typescript-deno', judge0Id: null, monaco: 'typescript', ext: 'ts', core: false },
  { id: 'go', label: 'Go 1.26', compilerId: 'go-1.26', judge0Id: null, monaco: 'go', ext: 'go', core: false },
  { id: 'rust', label: 'Rust 1.93', compilerId: 'rust-1.93', judge0Id: null, monaco: 'rust', ext: 'rs', core: false },
  { id: 'csharp', label: 'C# (.NET 10)', compilerId: 'dotnet-csharp-10', judge0Id: null, monaco: 'csharp', ext: 'cs', core: false },
  { id: 'kotlin', label: 'Kotlin 2.4', compilerId: 'kotlin-2.4', judge0Id: null, monaco: 'kotlin', ext: 'kt', core: false },
  { id: 'php', label: 'PHP 8.5', compilerId: 'php-8.5', judge0Id: null, monaco: 'php', ext: 'php', core: false },
  { id: 'ruby', label: 'Ruby 4.0', compilerId: 'ruby-4.0', judge0Id: null, monaco: 'ruby', ext: 'rb', core: false },
  { id: 'sql', label: 'SQL (SQLite 3)', compilerId: 'sqlite-3', judge0Id: null, monaco: 'sql', ext: 'sql', core: false },
  { id: 'bash', label: 'Bash 5.2', compilerId: 'bash-5.2', judge0Id: null, monaco: 'shell', ext: 'sh', core: false },
];

export const CORE_CODING_LANGUAGES = CODING_LANGUAGES.filter((l) => l.core);

export const PLAYGROUND_STARTER_CODE = {
  python: `import sys

def main():
    data = sys.stdin.read().strip()
    if data:
        print(f"Hello, {data}! Running on Python.")
    else:
        print("Hello from CodeForge Lab (Python)!")

if __name__ == "__main__":
    main()
`,
  java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (sc.hasNextLine()) {
            String input = sc.nextLine().trim();
            System.out.println("Hello, " + input + "! Running on Java.");
        } else {
            System.out.println("Hello from CodeForge Lab (Java)!");
        }
    }
}
`,
  c: `#include <stdio.h>
#include <string.h>

int main(void) {
    char buf[256];
    if (fgets(buf, sizeof(buf), stdin) != NULL) {
        buf[strcspn(buf, "\\r\\n")] = '\\0';
        printf("Hello, %s! Running on C.\\n", buf);
    } else {
        printf("Hello from CodeForge Lab (C)!\\n");
    }
    return 0;
}
`,
  cpp: `#include <iostream>
#include <string>
using namespace std;

int main() {
    string line;
    if (getline(cin, line) && !line.empty()) {
        cout << "Hello, " << line << "! Running on C++." << "\\n";
    } else {
        cout << "Hello from CodeForge Lab (C++)!" << "\\n";
    }
    return 0;
}
`,
  javascript: `const fs = require('fs');
const input = fs.readFileSync(0, 'utf8').trim();
if (input) {
  console.log(\`Hello, \${input}! Running on JavaScript (Node.js).\`);
} else {
  console.log('Hello from CodeForge Lab (JavaScript)!');
}
`,
  typescript: `const input = new TextDecoder().decode(Deno.readFileSync(0)).trim();
console.log(input ? \`Hello, \${input}! Running on TypeScript (Deno).\` : 'Hello from CodeForge Lab (TypeScript)!');
`,
  go: `package main

import (
\t"bufio"
\t"fmt"
\t"os"
\t"strings"
)

func main() {
\treader := bufio.NewReader(os.Stdin)
\tinput, _ := reader.ReadString('\\n')
\tinput = strings.TrimSpace(input)
\tif input != "" {
\t\tfmt.Printf("Hello, %s! Running on Go.\\n", input)
\t} else {
\t\tfmt.Println("Hello from CodeForge Lab (Go)!")
\t}
}
`,
  rust: `use std::io::{self, Read};

fn main() {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input).ok();
    let trimmed = input.trim();
    if !trimmed.is_empty() {
        println!("Hello, {}! Running on Rust.", trimmed);
    } else {
        println!("Hello from CodeForge Lab (Rust)!");
    }
}
`,
  csharp: `using System;

class Program {
    static void Main() {
        string? input = Console.ReadLine()?.Trim();
        if (!string.IsNullOrEmpty(input)) {
            Console.WriteLine($"Hello, {input}! Running on C#.");
        } else {
            Console.WriteLine("Hello from CodeForge Lab (C#)!");
        }
    }
}
`,
  kotlin: `fun main() {
    val input = readlnOrNull()?.trim()
    if (!input.isNullOrEmpty()) {
        println("Hello, $input! Running on Kotlin.")
    } else {
        println("Hello from CodeForge Lab (Kotlin)!")
    }
}
`,
  php: `<?php
$input = trim(stream_get_contents(STDIN));
echo $input !== '' ? "Hello, {$input}! Running on PHP.\\n" : "Hello from CodeForge Lab (PHP)!\\n";
`,
  ruby: `input = STDIN.read.strip
puts input.empty? ? "Hello from CodeForge Lab (Ruby)!" : "Hello, #{input}! Running on Ruby."
`,
  sql: `CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, score INTEGER);
INSERT INTO students VALUES (1, 'Aarav', 92), (2, 'Diya', 88), (3, 'Kabir', 95);
SELECT name, score FROM students ORDER BY score DESC;
`,
  bash: `read -r input || true
if [ -n "$input" ]; then
  echo "Hello, $input! Running on Bash."
else
  echo "Hello from CodeForge Lab (Bash)!"
fi
`,
};

export const PROBLEM_FALLBACK_CODE = {
  python: `import sys\n\ndef solve():\n    data = sys.stdin.read()\n    # Write your Python solution here\n\nif __name__ == '__main__':\n    solve()\n`,
  java: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Write your Java solution here\n    }\n}\n`,
  c: `#include <stdio.h>\n\nint main(void) {\n    // Write your C solution here\n    return 0;\n}\n`,
  cpp: `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your C++ solution here\n    return 0;\n}\n`,
  javascript: `const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\n// Write your JavaScript solution here\n`,
};

export function formatExecTime(timeValue) {
  if (timeValue === null || timeValue === undefined || timeValue === '') return '—';
  const str = String(timeValue).trim();
  if (str.endsWith('ms')) return str;
  const num = Number(str);
  if (!Number.isFinite(num)) return str;
  if (num < 1) return `${Math.round(num * 1000)} ms`;
  return `${num.toFixed(2)} s`;
}

export function formatExecMemory(memoryKb) {
  if (memoryKb === null || memoryKb === undefined || memoryKb === '') return '—';
  const num = Number(memoryKb);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num >= 1024) return `${(num / 1024).toFixed(2)} MB`;
  return `${Math.round(num)} KB`;
}
