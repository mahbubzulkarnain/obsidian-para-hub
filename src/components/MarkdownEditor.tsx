import { useRef } from "react";

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  rows?: number;
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder = "Enter markdown...",
  disabled = false,
  rows = 8,
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const insertMarkdown = (before: string, after: string = "") => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = value.substring(start, end);
    const newValue =
      value.substring(0, start) +
      before +
      selected +
      after +
      value.substring(end);

    onChange(newValue);
    setTimeout(() => {
      textarea.focus();
      textarea.selectionStart = start + before.length;
      textarea.selectionEnd = start + before.length + selected.length;
    }, 0);
  };

  const insertLine = (prefix: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const newValue =
      value.substring(0, lineStart) +
      prefix +
      value.substring(lineStart);

    onChange(newValue);
    setTimeout(() => {
      textarea.focus();
      textarea.selectionStart = start + prefix.length;
    }, 0);
  };

  const toolButtons = [
    { icon: "𝐁", title: "Bold", action: () => insertMarkdown("**", "**") },
    { icon: "𝐼", title: "Italic", action: () => insertMarkdown("*", "*") },
    { icon: "`", title: "Code", action: () => insertMarkdown("`", "`") },
    { icon: "❡", title: "H1", action: () => insertLine("# ") },
    { icon: "❢", title: "H2", action: () => insertLine("## ") },
    { icon: "❣", title: "H3", action: () => insertLine("### ") },
    { icon: "•", title: "List", action: () => insertLine("- ") },
    {
      icon: "⊡",
      title: "Code Block",
      action: () => insertMarkdown("```\n", "\n```"),
    },
    { icon: "🔗", title: "Link", action: () => insertMarkdown("[", "](url)") },
    {
      icon: "❝",
      title: "Quote",
      action: () => insertLine("> "),
    },
  ];

  return (
    <div className="para-hub__markdown-editor">
      <div className="para-hub__markdown-toolbar">
        {toolButtons.map((btn) => (
          <button
            key={btn.title}
            type="button"
            className="para-hub__markdown-btn"
            title={btn.title}
            onClick={btn.action}
            disabled={disabled}
          >
            {btn.icon}
          </button>
        ))}
      </div>

      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="para-hub__markdown-textarea"
        disabled={disabled}
        spellCheck="false"
      />

      <div className="para-hub__markdown-hint">
        💡 Tip: Support **bold**, *italic*, `code`, headings (#, ##, ###), lists, code blocks, links, quotes, dll
      </div>
    </div>
  );
}
