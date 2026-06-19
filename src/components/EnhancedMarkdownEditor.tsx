import { useRef } from "react";

interface EnhancedMarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  height?: number;
}

export function EnhancedMarkdownEditor({
  value,
  onChange,
  placeholder = "Tulis markdown di sini...",
  disabled = false,
  height = 350,
}: EnhancedMarkdownEditorProps) {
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
    { icon: "H1", title: "Heading 1", action: () => insertLine("# ") },
    { icon: "H2", title: "Heading 2", action: () => insertLine("## ") },
    { icon: "H3", title: "Heading 3", action: () => insertLine("### ") },
    { icon: "•", title: "List", action: () => insertLine("- ") },
    {
      icon: "{ }",
      title: "Code Block",
      action: () => insertMarkdown("```\n", "\n```"),
    },
    { icon: "🔗", title: "Link", action: () => insertMarkdown("[", "](url)") },
    { icon: "❝", title: "Quote", action: () => insertLine("> ") },
  ];

  return (
    <div className="para-hub__editor-container">
      <div className="para-hub__editor-toolbar">
        {toolButtons.map((btn) => (
          <button
            key={btn.title}
            type="button"
            className="para-hub__editor-btn"
            title={btn.title}
            onClick={btn.action}
            disabled={disabled}
          >
            {btn.icon}
          </button>
        ))}
        <span className="para-hub__editor-divider" />
        <span className="para-hub__editor-info">
          {value.length} chars · {value.split("\n").length} lines
        </span>
      </div>

      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="para-hub__editor-textarea"
        style={{ height: `${height}px` }}
        spellCheck="false"
      />

      <div className="para-hub__editor-hint">
        💡 Format: **bold** *italic* `code` # heading - list [link](url) &gt; quote ``` code block ```
      </div>
    </div>
  );
}
