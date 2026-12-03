import React, { useEffect, useId, useMemo, useState } from 'react';
import type { AppSettings, RoundingStep, TitheEntry } from '../types';
import {
  INCOME_CATEGORIES,
  MONEY_LOCATION_TAGS,
  PRESET_PERCENTAGES,
  ROUNDING_OPTIONS,
  calculateDualTithe,
  composeEntryNotes,
  formatNumberWithDots,
  formatPercentage,
  formatPesos,
  getTodayIso,
  parseEntryNotes,
  parsePesoInput,
  type MoneyLocationTag,
} from '../utils/titheMath';

export interface IncomeFormSubmission {
  concept: string;
  category: string;
  incomeAmount: number;
  date: string;
  percentage: number;
  roundingStep: RoundingStep;
  manualOverrideAmount: number | null;
  notes: string;
}

interface IncomeCalculatorFormProps {
  settings: AppSettings;
  initialEntry?: TitheEntry | null;
  submitLabel?: string;
  onSubmit: (data: IncomeFormSubmission) => void;
  onCancel?: () => void;
  compact?: boolean;
}

export function IncomeCalculatorForm({
  settings,
  initialEntry = null,
  submitLabel,
  onSubmit,
  onCancel,
  compact = false,
}: IncomeCalculatorFormProps) {
  const formId = useId();

  const [concept, setConcept] = useState(initialEntry?.concept ?? '');
  const [category, setCategory] = useState<string>(
    initialEntry?.category ?? INCOME_CATEGORIES[0]
  );
  const [amountInput, setAmountInput] = useState(
    initialEntry ? formatNumberWithDots(initialEntry.incomeAmount) : ''
  );
  const [date, setDate] = useState(initialEntry?.date ?? getTodayIso());
  const [percentageInput, setPercentageInput] = useState(
    String(initialEntry?.percentage ?? settings.defaultPercentage)
  );
  const [roundingStep, setRoundingStep] = useState<RoundingStep>(
    initialEntry?.roundingStep ?? settings.roundingStep
  );
  const [useManualOverride, setUseManualOverride] = useState(
    Boolean(initialEntry?.manualOverrideAmount)
  );
  const [manualOverrideInput, setManualOverrideInput] = useState(
    initialEntry?.manualOverrideAmount
      ? formatNumberWithDots(initialEntry.manualOverrideAmount)
      : ''
  );
  const initialParsedNotes = useMemo(
    () => parseEntryNotes(initialEntry?.notes ?? ''),
    [initialEntry?.notes]
  );
  const [locationTag, setLocationTag] = useState<MoneyLocationTag | null>(
    initialParsedNotes.locationTag
  );
  const [notes, setNotes] = useState(initialParsedNotes.detailNote);
  const [errors, setErrors] = useState<{
    concept?: string;
    amount?: string;
    percentage?: string;
    manualOverride?: string;
  }>({});

  // Keep default percentage & rounding step synced when creating a new entry and user hasn't typed yet
  useEffect(() => {
    if (!initialEntry && !amountInput && !concept) {
      setPercentageInput(String(settings.defaultPercentage));
      setRoundingStep(settings.roundingStep);
    }
  }, [settings.defaultPercentage, settings.roundingStep, initialEntry, amountInput, concept]);

  const parsedIncome = useMemo(() => parsePesoInput(amountInput), [amountInput]);

  const parsedPercentage = useMemo(() => {
    const normalized = percentageInput.replace(',', '.').trim();
    const num = Number.parseFloat(normalized);
    return Number.isFinite(num) ? num : NaN;
  }, [percentageInput]);

  const parsedOverride = useMemo(() => {
    if (!useManualOverride) return null;
    const val = parsePesoInput(manualOverrideInput);
    return val > 0 ? val : null;
  }, [useManualOverride, manualOverrideInput]);

  const preview = useMemo(() => {
    const effectivePct =
      Number.isFinite(parsedPercentage) && parsedPercentage > 0
        ? parsedPercentage
        : settings.defaultPercentage;
    return calculateDualTithe(parsedIncome, effectivePct, roundingStep, parsedOverride);
  }, [parsedIncome, parsedPercentage, roundingStep, parsedOverride, settings.defaultPercentage]);

  const handleAmountChange = (raw: string) => {
    const numeric = parsePesoInput(raw);
    setAmountInput(numeric > 0 ? formatNumberWithDots(numeric) : '');
    if (errors.amount) {
      setErrors((prev) => ({ ...prev, amount: undefined }));
    }
  };

  const handleOverrideChange = (raw: string) => {
    const numeric = parsePesoInput(raw);
    setManualOverrideInput(numeric > 0 ? formatNumberWithDots(numeric) : '');
    if (errors.manualOverride) {
      setErrors((prev) => ({ ...prev, manualOverride: undefined }));
    }
  };

  const handleSelectPreset = (pct: number) => {
    setPercentageInput(String(pct));
    if (errors.percentage) {
      setErrors((prev) => ({ ...prev, percentage: undefined }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};

    if (!concept.trim()) {
      nextErrors.concept = 'Ingresa una descripción o fuente del ingreso.';
    }
    if (parsedIncome <= 0) {
      nextErrors.amount = 'Ingresa un monto mayor a $0.';
    }
    if (!Number.isFinite(parsedPercentage) || parsedPercentage <= 0 || parsedPercentage > 100) {
      nextErrors.percentage = 'El porcentaje debe estar entre 0,1% y 100%.';
    }
    if (useManualOverride && (!parsedOverride || parsedOverride <= 0)) {
      nextErrors.manualOverride = 'Ingresa un valor manual mayor a $0 o desactiva el ajuste.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSubmit({
      concept: concept.trim(),
      category,
      incomeAmount: parsedIncome,
      date: date || getTodayIso(),
      percentage: Math.round(parsedPercentage * 10) / 10,
      roundingStep,
      manualOverrideAmount: useManualOverride ? parsedOverride : null,
      notes: composeEntryNotes(locationTag, notes),
    });

    if (!initialEntry) {
      setConcept('');
      setAmountInput('');
      setLocationTag(null);
      setNotes('');
      setUseManualOverride(false);
      setManualOverrideInput('');
      setPercentageInput(String(settings.defaultPercentage));
      setRoundingStep(settings.roundingStep);
      setErrors({});
    }
  };

  const activePctValue = Number.isFinite(parsedPercentage) ? parsedPercentage : 0;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-3">
        <div>
          <label
            htmlFor={`${formId}-concept`}
            className="block text-sm md:text-xs font-medium text-slate-700 mb-1"
          >
            Concepto del ingreso
          </label>
          <input
            id={`${formId}-concept`}
            type="text"
            value={concept}
            onChange={(e) => {
              setConcept(e.target.value);
              if (errors.concept) setErrors((prev) => ({ ...prev, concept: undefined }));
            }}
            placeholder="Ej. Quincena, consultoría, venta..."
            aria-invalid={Boolean(errors.concept)}
            className={`w-full rounded-lg border bg-white px-3 py-2.5 md:py-2 text-base md:text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 ${
              errors.concept ? 'border-red-500' : 'border-slate-300'
            }`}
          />
          {errors.concept && (
            <p role="alert" className="mt-1 text-xs font-medium text-red-700">
              {errors.concept}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${formId}-amount`}
              className="block text-sm md:text-xs font-medium text-slate-700 mb-1"
            >
              Monto del ingreso (pesos)
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base md:text-sm font-mono text-slate-500"
              >
                $
              </span>
              <input
                id={`${formId}-amount`}
                type="text"
                inputMode="numeric"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="691.667"
                aria-invalid={Boolean(errors.amount)}
                className={`w-full rounded-lg border bg-white pl-7 pr-3 py-2.5 md:py-2 text-base md:text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 ${
                  errors.amount ? 'border-red-500' : 'border-slate-300'
                }`}
              />
            </div>
            {errors.amount && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.amount}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${formId}-date`}
              className="block text-sm md:text-xs font-medium text-slate-700 mb-1"
            >
              Fecha del ingreso
            </label>
            <input
              id={`${formId}-date`}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 md:py-2 text-base md:text-sm tabular-nums text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${formId}-category`}
              className="block text-sm md:text-xs font-medium text-slate-700 mb-1"
            >
              Categoría
            </label>
            <select
              id={`${formId}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 md:py-2 text-base md:text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              {INCOME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${formId}-rounding`}
              className="block text-sm md:text-xs font-medium text-slate-700 mb-1"
            >
              Redondeo por encima
            </label>
            <select
              id={`${formId}-rounding`}
              value={roundingStep}
              onChange={(e) => setRoundingStep(Number(e.target.value) as RoundingStep)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 md:py-2 text-base md:text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              {ROUNDING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Percentage selector: presets + manual input */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={`${formId}-percentage`}
              className="block text-sm font-medium text-slate-700"
            >
              Porcentaje a entregar
            </label>
            <span className="text-xs text-slate-500">
              Predeterminado: {formatPercentage(settings.defaultPercentage)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Porcentajes rápidos"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200"
            >
              {PRESET_PERCENTAGES.map((preset) => {
                const isSelected = Math.abs(activePctValue - preset) < 0.01;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                      isSelected
                        ? 'bg-teal-800 text-white'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    {preset}%
                  </button>
                );
              })}
            </div>

            <div className="relative flex-1 min-w-[112px]">
              <input
                id={`${formId}-percentage`}
                type="text"
                inputMode="decimal"
                value={percentageInput}
                onChange={(e) => {
                  setPercentageInput(e.target.value);
                  if (errors.percentage) {
                    setErrors((prev) => ({ ...prev, percentage: undefined }));
                  }
                }}
                aria-label="Porcentaje manual personalizado"
                aria-invalid={Boolean(errors.percentage)}
                placeholder="Otro %"
                className={`w-full rounded-lg border bg-white pl-3 pr-7 py-2 text-sm font-mono tabular-nums text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 ${
                  errors.percentage ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-500"
              >
                %
              </span>
            </div>
          </div>

          {errors.percentage && (
            <p role="alert" className="mt-1 text-xs font-medium text-red-700">
              {errors.percentage}
            </p>
          )}
        </div>
      </div>

      {/* Live Single-Focus Calculation Preview Block */}
      <div
        data-testid="dual-calculation-preview"
        className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-sm md:text-xs font-semibold text-teal-800 whitespace-nowrap">
            Tu diezmo ({formatPercentage(preview.chosenPercentage)})
          </span>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {roundingStep > 1
              ? `Redondeo a ${formatPesos(roundingStep)}`
              : 'Sin redondeo'}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div
            data-testid="preview-final-amount"
            className="text-2xl font-bold font-mono tabular-nums text-teal-900"
          >
            {formatPesos(preview.finalToDeliver)}
          </div>
          <div className="text-sm md:text-xs text-slate-600 tabular-nums">
            Exacto: {formatPesos(preview.chosenExact)}
            {preview.chosenRoundingDiff > 0 && !useManualOverride && (
              <span className="text-teal-800">
                {' '}
                · +{formatPesos(preview.chosenRoundingDiff)} redondeo
              </span>
            )}
            {useManualOverride && parsedOverride && (
              <span className="text-amber-700"> · Ajuste manual</span>
            )}
          </div>
        </div>

        {/* Optional manual delivery amount override */}
        <div className="pt-2 border-t border-slate-200/80">
          <label className="inline-flex items-center gap-2 text-sm md:text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useManualOverride}
              onChange={(e) => {
                setUseManualOverride(e.target.checked);
                if (e.target.checked && !manualOverrideInput && preview.chosenRounded > 0) {
                  setManualOverrideInput(formatNumberWithDots(preview.chosenRounded));
                }
              }}
              className="h-4 w-4 rounded border-slate-300 text-teal-800 focus:ring-teal-700"
            />
            Editar manualmente el valor final a entregar
          </label>

          {useManualOverride && (
            <div className="mt-2.5">
              <label
                htmlFor={`${formId}-override`}
                className="sr-only"
              >
                Valor manual a entregar en pesos
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-500"
                >
                  $
                </span>
                <input
                  id={`${formId}-override`}
                  type="text"
                  inputMode="numeric"
                  value={manualOverrideInput}
                  onChange={(e) => handleOverrideChange(e.target.value)}
                  placeholder="Ej. 105.000"
                  className={`w-full rounded-lg border bg-white pl-7 pr-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 ${
                    errors.manualOverride ? 'border-red-500' : 'border-slate-300'
                  }`}
                />
              </div>
              {errors.manualOverride && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                  {errors.manualOverride}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Money location quick tags + optional observation */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`${formId}-notes`}
            className="block text-sm md:text-xs font-medium text-slate-700"
          >
            ¿Dónde está el dinero? / Observaciones
          </label>
          {locationTag && (
            <button
              type="button"
              onClick={() => setLocationTag(null)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Quitar
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Ubicación o medio del ingreso"
          className="flex flex-wrap items-center gap-1.5"
        >
          {MONEY_LOCATION_TAGS.map((tag) => {
            const isSelected = locationTag === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setLocationTag((prev) => (prev === tag ? null : tag))}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                  isSelected
                    ? 'bg-teal-800 text-white border-teal-800'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <input
          id={`${formId}-notes`}
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            compact
              ? 'Detalle opcional (ej. Bancolombia, Nequi, sobre en casa...)'
              : 'Ej. Bancolombia, Nequi o separado para el domingo'
          }
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 md:py-2 text-base md:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          className={`${
            onCancel ? '' : 'w-full'
          } px-5 py-2.5 text-sm font-semibold text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-800`}
        >
          {submitLabel ?? (initialEntry ? 'Guardar cambios' : 'Guardar como pendiente')}
        </button>
      </div>
    </form>
  );
}
