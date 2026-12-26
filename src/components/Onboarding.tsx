import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { safeLocal } from '../utils/safeStorage';

interface OnboardingStep {
  target: string; // data-onboarding attribute value
  title: string;
  description: string;
  placement: 'top' | 'bottom' | 'left' | 'right';
}

interface OnboardingProps {
  steps: OnboardingStep[];
  onComplete: () => void;
  onSkip: () => void;
}

const STORAGE_KEY = 'onboarding_completed';

function findVisibleTarget(name: string) {
  const isVisible = (target: Element) => {
    const { width, height } = target.getBoundingClientRect();
    return width > 0 && height > 0;
  };
  return (
    Array.from(document.querySelectorAll(`[data-onboarding="${name}"]`)).find(isVisible) ??
    Array.from(document.querySelectorAll(`[data-onboarding-fallback="${name}"]`)).find(isVisible)
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOnboarding() {
  const [isCompleted, setIsCompleted] = useState(() => {
    return safeLocal.getItem(STORAGE_KEY) === 'true';
  });

  const complete = useCallback(() => {
    safeLocal.setItem(STORAGE_KEY, 'true');
    setIsCompleted(true);
  }, []);

  const reset = useCallback(() => {
    safeLocal.removeItem(STORAGE_KEY);
    setIsCompleted(false);
  }, []);

  return { isCompleted, complete, reset };
}

export default function Onboarding({ steps, onComplete, onSkip }: OnboardingProps) {
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [tooltipHeight, setTooltipHeight] = useState(0);

  useLayoutEffect(() => {
    const tooltip = tooltipRef.current;
    if (!tooltip) return;
    const measure = () => setTooltipHeight(tooltip.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(tooltip);
    return () => observer.disconnect();
  }, []);

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const stepIndex = Math.min(currentStep, steps.length - 1);
  const step = steps[stepIndex];

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 6;
    const isLastStep = stepIndex === steps.length - 1;

    setIsVisible(false);
    setTargetRect(null);

    const tryFind = () => {
      if (cancelled) return;
      const target = findVisibleTarget(step.target);
      if (target) {
        const rect = target.getBoundingClientRect();
        setTargetRect(rect);
        target.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
          block: 'nearest',
        });
        window.setTimeout(() => {
          if (!cancelled) setIsVisible(true);
        }, 100);
        return;
      }
      attempts += 1;
      if (attempts < maxAttempts) {
        window.setTimeout(tryFind, 200);
        return;
      }
      if (isLastStep) {
        onCompleteRef.current();
      } else {
        setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
      }
    };

    const timer = window.setTimeout(tryFind, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [step.target, stepIndex, steps.length]);

  // Recalculate position on resize/scroll
  useEffect(() => {
    const updatePosition = () => {
      const target = findVisibleTarget(step.target);
      if (target) {
        setTargetRect(target.getBoundingClientRect());
      }
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [step.target]);

  const handleNext = () => {
    if (stepIndex < steps.length - 1) {
      setCurrentStep(stepIndex + 1);
    } else {
      onComplete();
    }
  };

  const handlePrev = () => {
    if (stepIndex > 0) {
      setCurrentStep(stepIndex - 1);
    }
  };

  const handleSkip = () => {
    onSkip();
  };

  // Trap focus inside the tooltip while the tour runs; Esc skips it.
  // lockScroll stays off so scrollIntoView can bring each target into view.
  const trapRef = useFocusTrap<HTMLDivElement>(true, { onEscape: handleSkip, lockScroll: false });
  const setTooltipNode = useCallback(
    (node: HTMLDivElement | null) => {
      tooltipRef.current = node;
      trapRef.current = node;
    },
    [trapRef],
  );

  // Calculate tooltip position
  const getTooltipStyle = (): React.CSSProperties => {
    if (!targetRect) return { opacity: 0 };

    const padding = 16;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const tooltipWidth = Math.min(360, viewportWidth - 2 * padding);

    let top = 0;
    let left = 0;

    switch (step.placement) {
      case 'bottom':
        top = targetRect.bottom + padding;
        if (top + tooltipHeight > viewportHeight - padding) {
          const above = targetRect.top - tooltipHeight - padding;
          if (above >= padding) top = above;
        }
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
        break;
      case 'top':
        top = targetRect.top - tooltipHeight - padding;
        left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2;
        break;
      case 'left':
        top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2;
        left = targetRect.left - tooltipWidth - padding;
        break;
      case 'right':
        top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2;
        left = targetRect.right + padding;
        break;
    }

    // Keep within viewport
    if (left < padding) left = padding;
    if (left + tooltipWidth > viewportWidth - padding) {
      left = viewportWidth - tooltipWidth - padding;
    }
    if (top < padding) top = padding;
    if (top + tooltipHeight > viewportHeight - padding) {
      top = viewportHeight - tooltipHeight - padding;
    }

    return {
      top,
      left,
      width: tooltipWidth,
      opacity: isVisible ? 1 : 0,
    };
  };

  // Spotlight style
  const getSpotlightStyle = (): React.CSSProperties => {
    if (!targetRect) return { opacity: 0 };

    const padding = 8;
    return {
      top: targetRect.top - padding,
      left: targetRect.left - padding,
      width: targetRect.width + padding * 2,
      height: targetRect.height + padding * 2,
      opacity: isVisible ? 1 : 0,
    };
  };

  return createPortal(
    <div
      className="onboarding-overlay"
      style={{ opacity: isVisible ? 1 : 0, pointerEvents: isVisible ? 'auto' : 'none' }}
    >
      {/* Spotlight */}
      <div
        className="onboarding-spotlight"
        style={{
          ...getSpotlightStyle(),
          pointerEvents: isVisible ? 'auto' : 'none',
        }}
      />

      {/* Tooltip */}
      <div
        ref={setTooltipNode}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-desc"
        tabIndex={-1}
        className="onboarding-tooltip"
        style={{
          ...getTooltipStyle(),
          pointerEvents: isVisible ? 'auto' : 'none',
        }}
      >
        {/* Progress indicator */}
        <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
          {steps.map((s, index) => (
            <div
              key={s.target}
              className={`h-1 rounded-full transition-all duration-300 ${
                index === stepIndex
                  ? 'w-6 bg-accent-500'
                  : index < stepIndex
                    ? 'w-2 bg-accent-500/50'
                    : 'w-2 bg-[var(--rv-bd2)]'
              }`}
            />
          ))}
        </div>

        {/* Content */}
        <h3
          id="onboarding-title"
          className="rv-d mb-2 text-[30px] leading-none text-[var(--rv-tx)]"
          aria-live="polite"
        >
          {step.title}
        </h3>
        <p id="onboarding-desc" className="mb-5 text-sm leading-5 text-[var(--rv-tx2)]">
          {step.description}
        </p>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
          <button
            type="button"
            onClick={handleSkip}
            className="onboarding-action min-h-11 rounded-lg px-1.5 text-sm font-semibold text-[var(--rv-tx2)] hover:text-[var(--rv-tx)]"
          >
            {t('onboarding.skip', 'Skip')}
          </button>

          <div className="flex gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="btn btn-secondary onboarding-action"
              >
                {t('common.back', 'Back')}
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="btn btn-primary onboarding-action"
            >
              {stepIndex === steps.length - 1
                ? t('onboarding.finish', 'Finish')
                : t('common.next', 'Next')}
            </button>
          </div>
        </div>
      </div>

      {/* Click handler to advance on target click — only when overlay is fully visible */}
      {targetRect && isVisible && (
        <div
          aria-hidden="true"
          className="absolute cursor-pointer"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
          onClick={handleNext}
        />
      )}
    </div>,
    document.body,
  );
}
