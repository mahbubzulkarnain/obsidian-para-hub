import React from "react";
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
  height = 350,
}: EnhancedMarkdownEditorProps) {
  return (
    <div className="para-hub__md-editor-wrapper">
      <MDEditor
        value={value}
        onChange={(val) => onChange(val || "")}
        preview="live"
        height={height}
        visibleDragbar={true}
        hideToolbar={false}
        enableScroll={true}
        textareaProps={{
          disabled: disabled,
          placeholder: placeholder,
        }}
        className="para-hub__md-editor-inner"
      />
    </div>
  );
}
