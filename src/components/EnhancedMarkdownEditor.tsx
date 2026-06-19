import React, { useState } from "react";
import MDEditor from "@uiw/react-md-editor";
import "@uiw/react-md-editor/markdown-editor.css";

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
  placeholder = "Enter markdown...",
  disabled = false,
  height = 400,
}: EnhancedMarkdownEditorProps) {
  const [preview, setPreview] = useState<"live" | "edit" | "preview">("live");

  return (
    <div className="para-hub__enhanced-editor" data-color-mode="dark">
      <div className="para-hub__enhanced-editor-toolbar">
        <div className="para-hub__enhanced-editor-preview-toggle">
          <button
            className={`para-hub__preview-btn ${preview === "edit" ? "para-hub__preview-btn--active" : ""}`}
            onClick={() => setPreview("edit")}
            title="Edit only"
            disabled={disabled}
          >
            ✏️ Edit
          </button>
          <button
            className={`para-hub__preview-btn ${preview === "live" ? "para-hub__preview-btn--active" : ""}`}
            onClick={() => setPreview("live")}
            title="Live preview"
            disabled={disabled}
          >
            👁️ Preview
          </button>
          <button
            className={`para-hub__preview-btn ${preview === "preview" ? "para-hub__preview-btn--active" : ""}`}
            onClick={() => setPreview("preview")}
            title="Preview only"
            disabled={disabled}
          >
            📖 Result
          </button>
        </div>
        <span className="para-hub__editor-hint">
          💡 Markdown format supported: **bold**, *italic*, `code`, headings, lists, code blocks, links, quotes
        </span>
      </div>

      <div className="para-hub__enhanced-editor-container">
        <MDEditor
          value={value}
          onChange={(val) => onChange(val || "")}
          preview={preview}
          height={height}
          visibleDragbar={true}
          hideToolbar={false}
          enableScroll={true}
          textareaProps={{
            disabled: disabled,
            placeholder: placeholder,
          }}
          className="para-hub__md-editor"
        />
      </div>

      <div className="para-hub__editor-footer">
        <span className="para-hub__char-count">
          {value.length} characters · {value.split("\n").length} lines
        </span>
      </div>
    </div>
  );
}
