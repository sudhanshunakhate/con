import React, { useState } from 'react';
import { ChevronRight, ChevronDown, FileText, PlusCircle, Trash2, FolderPlus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface FileNode {
  id: string;
  name: string;
  type?: 'file' | 'directory';
  is_directory?: number;
  children?: FileNode[];
  isOpen?: boolean;
}

interface FileTreeProps {
  node: FileNode;
  level: number;
  onMention: (node: FileNode) => void;
  onDelete: (id: string) => void;
  onAdd: (parentId: string, type: 'file' | 'directory') => void;
}

export default function FileTree({ node, level, onMention, onDelete, onAdd }: FileTreeProps) {
  const [isOpen, setIsOpen] = useState(false);

  const isDirectory = node.is_directory === 1 || node.type === 'directory';

  return (
    <div className="file-tree-item" style={{ marginLeft: level * 12 }}>
      <div className="file-row group">
        {isDirectory ? (
          <button onClick={() => setIsOpen(!isOpen)} className="toggle-btn">
            {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <FileText size={14} className="file-icon" />
        )}
        
        <span 
          className="node-name" 
          onClick={() => !isDirectory && onMention(node)}
        >
          {node.name}
        </span>

        <div className="node-actions opacity-0 group-hover:opacity-100 flex gap-1">
          {isDirectory && (
            <button onClick={() => onAdd(node.id, 'file')} title="New File">
              <PlusCircle size={12} />
            </button>
          )}
          <button onClick={() => onDelete(node.id)} title="Delete" className="text-red-500">
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isDirectory && isOpen && node.children && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="node-children"
          >
            {node.children.map(child => (
              <FileTree 
                key={child.id}
                node={child}
                level={level + 1}
                onMention={onMention}
                onDelete={onDelete}
                onAdd={onAdd}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
