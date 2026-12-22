"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  deleteMediaAction,
  uploadMediaAction,
  type PropertyActionState,
} from "@/modules/properties/actions";
import type { PropertyMediaRecord } from "@/modules/properties/media";
import type { UnitRecord } from "@/modules/units/service";

interface MediaManagerProps {
  propertyId: string;
  media: PropertyMediaRecord[];
  units: UnitRecord[];
  maxMedia: number;
  canEdit: boolean;
}

const initialState: PropertyActionState = null;

function MediaCard({
  item,
  unitName,
  canEdit,
  onDeleteError,
}: {
  item: PropertyMediaRecord;
  unitName: string | null;
  canEdit: boolean;
  onDeleteError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [isDeleting, startTransition] = useTransition();

  function handleDelete() {
    onDeleteError(null);
    const formData = new FormData();
    formData.set("mediaId", item.id);

    startTransition(async () => {
      try {
        const result = await deleteMediaAction(formData);
        if (result?.error) {
          onDeleteError(result.error);
          return;
        }
        router.refresh();
      } catch (error) {
        onDeleteError(
          error instanceof Error
            ? error.message
            : "No se pudo eliminar la fotografía."
        );
      }
    });
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.publicUrl}
          alt={item.altText || "Fotografía del alojamiento"}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {unitName ? unitName : "Alojamiento general"}
            </span>
            <span className="text-xs text-slate-500">
              Orden: {item.sortOrder}
            </span>
          </div>

          <p className="line-clamp-2 text-sm text-slate-700">
            {item.altText || "Sin texto alternativo"}
          </p>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="inline-flex w-full items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? "Eliminando..." : "Eliminar fotografía"}
          </button>
        ) : null}
      </div>
    </article>
  );
}

export function MediaManager({
  propertyId,
  media,
  units,
  maxMedia,
  canEdit,
}: MediaManagerProps) {
  const router = useRouter();
  const [uploadState, uploadFormAction, isUploading] = useActionState(
    uploadMediaAction,
    initialState
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const uploadFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (uploadState?.success) {
      uploadFormRef.current?.reset();
      router.refresh();
    }
  }, [uploadState?.success, router]);

  const totalMedia = media.length;
  const quotaReached = totalMedia >= maxMedia;
  const unitMap = new Map(units.map((unit) => [unit.id, unit.name]));

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Fotografías del alojamiento
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Galería
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Sube imágenes de tus espacios exteriores, áreas comunes y
              unidades para mostrar a tus huéspedes.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Cupo de galería
            </p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">
              {totalMedia} / {maxMedia} fotos
            </p>
          </div>
        </div>

        {!canEdit ? (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            Solo el propietario de la organización puede subir o eliminar
            fotografías.
          </div>
        ) : null}

        <form
          ref={uploadFormRef}
          action={uploadFormAction}
          className="mt-6 space-y-5 border-t border-slate-100 pt-6"
          noValidate
        >
          <input type="hidden" name="propertyId" value={propertyId} />

          <h2 className="text-base font-semibold text-slate-900">
            Subir nueva fotografía
          </h2>

          {uploadState?.error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {uploadState.error}
            </div>
          ) : null}

          {uploadState?.success ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {uploadState.success}
            </div>
          ) : null}

          {quotaReached ? (
            <div
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              Has alcanzado el límite de {maxMedia} fotografías para este
              alojamiento. Elimina alguna imagen si deseas subir una nueva.
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="media-file"
                className="block text-sm font-medium text-slate-700"
              >
                Archivo de imagen
              </label>
              <input
                id="media-file"
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
                disabled={quotaReached || !canEdit}
                aria-describedby="media-file-help"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-teal-800 hover:file:bg-teal-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
              <p id="media-file-help" className="mt-1.5 text-xs text-slate-500">
                Formatos permitidos: JPG, PNG o WebP. Tamaño máximo: 5 MB.
              </p>
            </div>

            <div>
              <label
                htmlFor="media-unit"
                className="block text-sm font-medium text-slate-700"
              >
                Unidad asociada (opcional)
              </label>
              <select
                id="media-unit"
                name="unitId"
                defaultValue=""
                disabled={quotaReached || !canEdit}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">Alojamiento general (sin unidad)</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="media-sort-order"
                className="block text-sm font-medium text-slate-700"
              >
                Orden de visualización
              </label>
              <input
                id="media-sort-order"
                name="sortOrder"
                type="number"
                min={0}
                step={1}
                defaultValue={totalMedia + 1}
                disabled={quotaReached || !canEdit}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="media-alt-text"
                className="block text-sm font-medium text-slate-700"
              >
                Descripción o texto alternativo (opcional)
              </label>
              <input
                id="media-alt-text"
                name="altText"
                type="text"
                maxLength={200}
                disabled={quotaReached || !canEdit}
                placeholder="Ej. Vista panorámica desde la terraza de la cabaña"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isUploading || quotaReached || !canEdit}
              className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isUploading ? "Subiendo..." : "Subir fotografía"}
            </button>
          </div>
        </form>
      </section>

      <section aria-label="Fotografías cargadas" className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Fotografías cargadas ({totalMedia})
        </h2>

        {deleteError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {deleteError}
          </div>
        ) : null}

        {media.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-900">
              Aún no hay fotografías en tu galería
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Sube tu primera imagen en formato JPG, PNG o WebP usando el
              formulario superior.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {media.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                unitName={item.unitId ? (unitMap.get(item.unitId) ?? null) : null}
                canEdit={canEdit}
                onDeleteError={setDeleteError}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
