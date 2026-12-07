"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal, ModalFooterActions } from "@/components/ui/modal";

interface AddBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: { title: string; author: string; category: string; isbn: string; quantity: number; cost_price: number; selling_price: number }) => Promise<void> | void;
  initialData?: { title: string; author: string; category?: string; isbn?: string | null; quantity: number; cost_price?: number; selling_price?: number };
}

export function AddBookModal({ isOpen, onClose, onSubmit, initialData }: AddBookModalProps) {
  const [formData, setFormData] = useState({
    title: "",
    author: "",
    category: "General",
    isbn: "",
    quantity: "1",
    cost_price: "0",
    selling_price: "0",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialData) {
      setFormData({
        title: initialData.title,
        author: initialData.author,
        category: initialData.category || "General",
        isbn: initialData.isbn || "",
        quantity: initialData.quantity.toString(),
        cost_price: String(initialData.cost_price ?? 0),
        selling_price: String(initialData.selling_price ?? 0),
      });
    } else {
      setFormData({ title: "", author: "", category: "General", isbn: "", quantity: "1", cost_price: "0", selling_price: "0" });
    }
    setError("");
    setIsSubmitting(false);
  }, [initialData, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await onSubmit({
        title: formData.title.trim(),
        author: formData.author.trim(),
        category: formData.category.trim() || "General",
        isbn: formData.isbn.trim(),
        quantity: parseInt(formData.quantity, 10),
        cost_price: parseFloat(formData.cost_price),
        selling_price: parseFloat(formData.selling_price),
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save this book. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? "Edit book" : "Add book"}
      description="Add a title to your library catalog."
      footer={
        <ModalFooterActions
          formId="book-form"
          onCancel={onClose}
          submitLabel={initialData ? "Save changes" : "Add book"}
          isSubmitting={isSubmitting}
        />
      }
    >
      <form id="book-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">Book title</Label>
          <Input
            id="title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="Title"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <Input id="category" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} placeholder="General" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="isbn">ISBN</Label>
            <Input id="isbn" value={formData.isbn} onChange={(e) => setFormData({ ...formData, isbn: e.target.value })} placeholder="Optional" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="author">Author</Label>
          <Input
            id="author"
            value={formData.author}
            onChange={(e) => setFormData({ ...formData, author: e.target.value })}
            placeholder="Author name"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="quantity">Quantity</Label>
          <Input
            id="quantity"
            type="number"
            min="1"
            value={formData.quantity}
            onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="cost_price">Cost price</Label>
            <Input id="cost_price" type="number" min="0" step="0.01" value={formData.cost_price} onChange={(e) => setFormData({ ...formData, cost_price: e.target.value })} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="selling_price">Selling price</Label>
            <Input id="selling_price" type="number" min="0" step="0.01" value={formData.selling_price} onChange={(e) => setFormData({ ...formData, selling_price: e.target.value })} required />
          </div>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  );
}
