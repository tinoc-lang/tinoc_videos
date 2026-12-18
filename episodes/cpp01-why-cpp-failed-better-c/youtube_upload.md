# YouTube Upload Kit — Video #1

## Title
`Why C++ Failed to Become a 'Better C'`

*(Backup A/B test title: `Why Linux Still Refuses C++ (In 3 Minutes)`)*

## Thumbnail Spec (Show-vs-Tell, 1280×720)
- **Background:** Deep charcoal `#141418` with subtle radial split glow (emerald left, rose right).
- **Top Center Code Pill:** `a = b;` in crisp JetBrains Mono (pure white, huge).
- **Left Half (C):** Emerald badge `C` -> `mov eax, ebx` (`1 CPU instruction`).
- **Right Half (C++):** Rose badge `C++` -> stacked red error/call boxes (`malloc`, `operator=`, `throw!`).
- **Rule:** Maximum 3 short text elements. No faces, no paragraph text, instant visual contrast on mobile.

## Description
```text
One line of code: `a = b;`.
In C, it is a single CPU instruction.
In C++, it can allocate heap memory, run invisible constructors, and throw an exception.

In under 4 minutes, we break down the three architectural decisions that kept C++ from ever replacing C as a simple systems language:

00:00 The 1-Line Illusion (`a = b;`)
00:34 Reason 1: Hidden Control Flow
01:22 Reason 2: The Header Copy-Paste Tax
02:02 Reason 3: No Stable ABI
02:45 Why Everyone Uses a Different Subset (C++26)
03:20 Up Next

If you write C, C++, Rust, or Zig, which C++ feature does your team ban first? Drop it below.
```

## Pinned Comment
> Be honest: if you work on a C++ codebase, which features are banned in your style guide (`-fno-exceptions`, `-fno-rtti`, no STL, no `iostream`)?

## Tags
`c++, c programming, why c++ failed, systems programming, compilers, c++ abi, cpp26, hidden control flow, low level programming, software engineering`
