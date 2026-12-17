import { ChangeEvent, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Image as ImageIcon, ImagePlus, Loader2, RotateCcw, Star, Trash2 } from 'lucide-react';
import { uploadPropertyImages } from '../../services/api';
import {
  moveImageItem,
  setCoverImageItem,
  validateImageFiles,
} from '../../utils/imageUploadValidation';

interface PropertyImageUploadProps {
  images: string[];
  onChange: (images: string[]) => void;
}

export function PropertyImageUpload({ images, onChange }: PropertyImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const performUpload = async (filesToUpload: File[]) => {
    setIsUploading(true);
    setUploadProgress(null);
    setUploadSuccess(false);
    setError(null);
    try {
      const result = await uploadPropertyImages(filesToUpload, (percent) => {
        setUploadProgress(percent);
      });
      onChange([...images, ...result.images]);
      setFailedFiles([]);
      setUploadSuccess(true);
    } catch {
      setUploadSuccess(false);
      setFailedFiles(filesToUpload);
      setError('Property image upload failed. Please try again.');
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    const { valid, errors } = validateImageFiles(files, images.length);

    if (errors.length > 0) {
      setError(errors.join(' '));
    } else {
      setError(null);
    }

    if (valid.length === 0) {
      e.target.value = '';
      return;
    }

    await performUpload(valid as File[]);
    e.target.value = '';
  };

  const handleRemove = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
  };

  const handleSetCover = (index: number) => {
    onChange(setCoverImageItem(images, index));
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    onChange(moveImageItem(images, fromIndex, toIndex));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="block text-sm font-medium text-slate-700">Property Images</span>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isUploading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ImagePlus className="h-4 w-4" />
          )}
          {isUploading ? 'Uploading...' : 'Select Images'}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {isUploading && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                Uploading
              </span>
              <span>Uploading images...</span>
            </span>
            {uploadProgress !== null && <span>{uploadProgress}%</span>}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-indigo-600 transition-all duration-150"
              style={{ width: `${uploadProgress ?? 0}%` }}
            />
          </div>
        </div>
      )}

      {uploadSuccess && !isUploading && !error && (
        <p role="status" className="flex items-center gap-1.5 text-xs text-emerald-600">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Upload complete
        </p>
      )}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-2 text-xs text-red-600">
          <span className="inline-flex items-center gap-1.5">
            {failedFiles.length > 0 && (
              <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                Failed
              </span>
            )}
            <span>{error}</span>
          </span>
          {failedFiles.length > 0 && !isUploading && (
            <button
              type="button"
              onClick={() => performUpload(failedFiles)}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-red-300 bg-white px-2 py-1 font-medium text-red-700 hover:bg-red-50"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      )}

      {images.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
          <ImageIcon className="h-6 w-6 text-slate-400" />
          <p className="mt-2 text-xs font-medium text-slate-700">No property images selected</p>
          <p className="mt-0.5 text-xs text-slate-500">Choose images to preview your property</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
            >
              <img
                src={url}
                alt={`Property preview ${index + 1}`}
                className="h-28 w-full object-cover"
              />

              {index === 0 && (
                <span className="absolute left-1.5 top-1.5 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Cover
                </span>
              )}
              <span className="absolute right-1.5 top-1.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                Uploaded
              </span>

              <div className="flex items-center justify-between gap-1 border-t border-slate-200 bg-white px-1.5 py-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove(index, index - 1)}
                    disabled={index === 0}
                    title="Move left"
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(index, index + 1)}
                    disabled={index === images.length - 1}
                    title="Move right"
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {index !== 0 && (
                    <button
                      type="button"
                      onClick={() => handleSetCover(index)}
                      title="Set as cover image"
                      className="rounded p-1 text-amber-600 hover:bg-amber-50"
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    title="Remove image"
                    className="rounded p-1 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
