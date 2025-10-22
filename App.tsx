import React, { useState, useEffect, useCallback, useRef } from 'react';
import { KolParams, CalculationResult, ScenarioResult, Preset } from './types';

const defaultParams: KolParams = {
    kolName: '阿揚',
    profitRateB: 15,
    guaranteeAmount: 25000,
    thresholdAmount: 200000,
    upgradedProfitRate: 20,
    bonusAmount: 10000,
    kolPrice: 1649,
    normalPrice: 1690,
};

const initialPresets: Preset[] = [
    {
        id: 'preset-a',
        name: '方案A (20% 純分潤)',
        data: {
            profitRateB: 20,
            guaranteeAmount: 0,
            thresholdAmount: 0,
            upgradedProfitRate: 20,
            bonusAmount: 0,
            kolPrice: 1690,
            normalPrice: 1690,
        },
    },
    {
        id: 'preset-b',
        name: '方案B (15% + 保底)',
        data: {
            profitRateB: 15,
            guaranteeAmount: 25000,
            thresholdAmount: 0,
            upgradedProfitRate: 15,
            bonusAmount: 0,
            kolPrice: 1690,
            normalPrice: 1690,
        },
    },
    {
        id: 'preset-c',
        name: '方案C (10% + 加碼)',
        data: {
            profitRateB: 10,
            guaranteeAmount: 0,
            thresholdAmount: 0,
            upgradedProfitRate: 10,
            bonusAmount: 10000,
            kolPrice: 1690,
            normalPrice: 1690,
        },
    },
    {
        id: 'preset-threshold',
        name: '門檻方案 (15%->20% + 保底)',
        data: {
            profitRateB: 15,
            guaranteeAmount: 25000,
            thresholdAmount: 200000,
            upgradedProfitRate: 20,
            bonusAmount: 0,
            kolPrice: 1690,
            normalPrice: 1690,
        },
    },
];

const initialPresetIds = initialPresets.map(p => p.id);


const formatNumber = (num: number): string => {
    if (isNaN(num)) return '0';
    return new Intl.NumberFormat('en-US').format(Math.round(num));
};

const calculateResults = (params: KolParams): CalculationResult => {
    const revenueScenarios = [10000, 50000, 100000, 200000, 300000, 500000];
    if (!revenueScenarios.includes(params.thresholdAmount) && params.thresholdAmount > 0) {
        revenueScenarios.push(params.thresholdAmount);
    }
    
    const guaranteeBreakevenRevenue = params.profitRateB > 0
        ? (params.guaranteeAmount + params.bonusAmount) / (params.profitRateB / 100)
        : 0;

    if (guaranteeBreakevenRevenue > 0) {
        revenueScenarios.push(guaranteeBreakevenRevenue);
    }

    revenueScenarios.sort((a, b) => a - b);
    
    const uniqueScenarios = [...new Set(revenueScenarios)];

    const getPlanResult = (revenue: number, { rate, threshold = 0, upgradedRate = rate, guarantee = 0, bonus = 0 }: { rate: number, threshold?: number, upgradedRate?: number, guarantee?: number, bonus?: number }) => {
        const isThresholdMetForOriginal = params.thresholdAmount > 0 && revenue >= params.thresholdAmount;
        const originalRate = isThresholdMetForOriginal ? params.upgradedProfitRate : params.profitRateB;
        const original = revenue * (params.profitRateB / 100);

        const isThresholdMet = threshold > 0 && revenue >= threshold;
        const effectiveRate = isThresholdMet ? upgradedRate : rate;
        const profitBeforeModifiers = revenue * (effectiveRate / 100);
        
        const actual = Math.max(profitBeforeModifiers, guarantee) + bonus;
        
        return { original, actual };
    };


    return uniqueScenarios.map(revenue => {
        const N = Math.ceil(revenue / params.kolPrice);
        const revenueDifference = (params.normalPrice - params.kolPrice) * N;

        const isBreakeven = guaranteeBreakevenRevenue > 0 && Math.abs(revenue - guaranteeBreakevenRevenue) < 0.01;

        const mainResult = getPlanResult(revenue, {
            rate: params.profitRateB,
            threshold: params.thresholdAmount,
            upgradedRate: params.upgradedProfitRate,
            guarantee: params.guaranteeAmount,
            bonus: params.bonusAmount
        });
        
        const planAOriginal = revenue * (20 / 100);
        const planA = { original: planAOriginal, actual: planAOriginal };

        const planBOriginal = revenue * (15 / 100);
        const planB = { original: planBOriginal, actual: Math.max(planBOriginal, params.guaranteeAmount) };
        
        const planCOriginal = revenue * (10 / 100);
        const planC = { original: planCOriginal, actual: planCOriginal + 10000 };


        return {
            revenue,
            estimatedSales: N,
            revenueDifference,
            isBreakeven,
            mainResult,
            planA,
            planB,
            planC,
        };
    });
};

const InfoTooltip = ({ explanations }: { explanations: string[] }) => {
    if (explanations.length === 0) return null;

    return (
        <div className="relative flex items-center group ml-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-400 cursor-pointer" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max p-2 bg-gray-800 text-white text-xs rounded-md shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
                {explanations.map((exp, index) => <div key={index}>{exp}</div>)}
                 <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-gray-800"></div>
            </div>
        </div>
    );
};

const BreakevenTooltip = ({ info, onClose }: {
    info: { data: KolParams | null; position: { top: number; left: number } },
    onClose: () => void
}) => {
    if (!info.data) return null;

    const tooltipRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState(info.position);
    const dragOffset = useRef({ x: 0, y: 0 });

    useEffect(() => {
        setPosition(info.position);
    }, [info.position]);

    const handleMouseMove = useCallback((e: MouseEvent) => {
        setPosition({
            top: e.clientY - dragOffset.current.y,
            left: e.clientX - dragOffset.current.x,
        });
    }, []);

    const handleMouseUp = useCallback(() => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
    }, [handleMouseMove]);

    const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        if (tooltipRef.current && e.button === 0) { // Only drag with left mouse button
            const rect = tooltipRef.current.getBoundingClientRect();
            dragOffset.current = {
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
            };
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        }
    }, [handleMouseMove, handleMouseUp]);
    
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (tooltipRef.current && !tooltipRef.current.contains(event.target as Node)) {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            handleMouseUp();
        };
    }, [onClose, handleMouseUp]);

    const {
        profitRateB,
        guaranteeAmount,
        bonusAmount,
        thresholdAmount,
        upgradedProfitRate,
        kolPrice,
        normalPrice
    } = info.data;

    const details = [
        { label: '分潤率', value: `${profitRateB}%` },
        { label: '保底金額', value: `$${formatNumber(guaranteeAmount)}` },
        { label: '製片加碼金額', value: `$${formatNumber(bonusAmount)}` },
        { label: '達標門檻', value: thresholdAmount > 0 ? `$${formatNumber(thresholdAmount)}` : '無' },
        { label: '分潤升級率', value: upgradedProfitRate > profitRateB ? `${upgradedProfitRate}%` : '無' },
        { label: '手把KOL售價', value: `$${formatNumber(kolPrice)}` },
        { label: '手把正常售價', value: `$${formatNumber(normalPrice)}` },
    ];

    return (
        <div
            ref={tooltipRef}
            style={{ top: `${position.top}px`, left: `${position.left}px` }}
            className="fixed z-20 bg-white p-4 rounded-lg shadow-xl border border-gray-200 w-64"
        >
            <div 
                onMouseDown={handleMouseDown}
                className="flex justify-between items-center mb-3 cursor-move"
            >
                <h4 className="font-bold text-gray-800 select-none">平衡點條件</h4>
                <button onClick={onClose} className="text-gray-400 hover:text-gray-600 font-bold text-xl leading-none cursor-pointer">&times;</button>
            </div>
            <div className="space-y-1.5 text-sm select-none">
                {details.map(item => (
                    <div key={item.label} className="flex justify-between">
                        <span className="text-gray-600">{item.label}</span>
                        <span className="font-semibold text-gray-800">{item.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};


const App: React.FC = () => {
    const [activeTab, setActiveTab] = useState<'paste' | 'manual'>('manual');
    const [textInput, setTextInput] = useState('');
    const [params, setParams] = useState<KolParams>(defaultParams);
    const [results, setResults] = useState<CalculationResult>(() => calculateResults(defaultParams));
    const [exampleResults] = useState<CalculationResult>(() => calculateResults(defaultParams));
    const [showExample, setShowExample] = useState(false);
    const [showMoreResults, setShowMoreResults] = useState(false);
    const [showComparison, setShowComparison] = useState(false);
    const [tooltipInfo, setTooltipInfo] = useState<{
        visible: boolean;
        data: KolParams | null;
        position: { top: number; left: number };
    }>({ visible: false, data: null, position: { top: 0, left: 0 } });
    const [focusedField, setFocusedField] = useState<{ form: string; field: string; } | null>(null);


    const [presets, setPresets] = useState<Preset[]>([]);
    const [newPresetName, setNewPresetName] = useState('');
    const [selectedPreset, setSelectedPreset] = useState('');

    const [projectionParams, setProjectionParams] = useState({
        guarantee: params.guaranteeAmount,
        rate: params.profitRateB,
        bonus: params.bonusAmount,
    });
    
    const [forwardCalcParams, setForwardCalcParams] = useState({
        revenue: 100000,
        guarantee: 25000,
        bonus: 10000,
        rate: 15,
    });
    
    const [conversionEstimatorParams, setConversionEstimatorParams] = useState({
        viewCount: 100000,
        conversionRate: '0.03',
        unitPrice: params.kolPrice,
    });
    const [showConversionInfo, setShowConversionInfo] = useState(false);


    useEffect(() => {
        let loadedPresets: Preset[] = [];
        try {
            const savedPresets = localStorage.getItem('kol-presets');
            if (savedPresets) {
                loadedPresets = JSON.parse(savedPresets);
            }
        } catch (error) {
            console.error("Failed to load presets from localStorage", error);
        }

        if (loadedPresets.length > 0) {
            setPresets(loadedPresets);
        } else {
            setPresets(initialPresets);
        }
    }, []);


    useEffect(() => {
        localStorage.setItem('kol-presets', JSON.stringify(presets));
    }, [presets]);

    useEffect(() => {
        setConversionEstimatorParams(prev => ({ ...prev, unitPrice: params.kolPrice }));
    }, [params.kolPrice]);


    const handleRecalculate = useCallback(() => {
        const newResults = calculateResults(params);
        setResults(newResults);
    }, [params]);

    useEffect(() => {
        handleRecalculate();
    }, [handleRecalculate]);

    const parseAndSetParams = (text: string) => {
        const newParams = { ...defaultParams };

        const nameMatch = text.match(/提供方案給(.*?)參考/);
        if (nameMatch) newParams.kolName = nameMatch[1].trim();

        const profitRateMatch = text.match(/採 (\d+)% 分潤機制/);
        if (profitRateMatch) newParams.profitRateB = parseInt(profitRateMatch[1], 10);

        const guaranteeMatch = text.match(/保底(\d{1,3}(,\d{3})*)/);
        if (guaranteeMatch) newParams.guaranteeAmount = parseInt(guaranteeMatch[1].replace(/,/g, ''), 10);
        
        const thresholdMatch = text.match(/業績超過(\d{1,3}(,\d{3})*)/);
        if (thresholdMatch) newParams.thresholdAmount = parseInt(thresholdMatch[1].replace(/,/g, ''), 10);
        
        const upgradedRateMatch = text.match(/提升至(\d+)%/);
        if (upgradedRateMatch) newParams.upgradedProfitRate = parseInt(upgradedRateMatch[1], 10);

        const kolPriceMatch = text.match(/優惠價(\d{1,3}(,\d{3})*)/);
        if (kolPriceMatch) newParams.kolPrice = parseInt(kolPriceMatch[1].replace(/,/g, ''), 10);

        setParams(newParams);
    };

    const handleParse = () => {
        parseAndSetParams(textInput);
    };

    const handleParamChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        const numericValue = value.replace(/[^0-9]/g, '');
        setParams(prev => ({ ...prev, [name]: numericValue === '' ? 0 : parseInt(numericValue, 10) }));
    };

    const handleProjectionChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        const numericValue = value.replace(/[^0-9]/g, '');
        setProjectionParams(prev => ({ ...prev, [name]: numericValue === '' ? 0 : parseInt(numericValue, 10) }));
    };

    const handleForwardCalcChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        const numericValue = value.replace(/[^0-9]/g, '');
        setForwardCalcParams(prev => ({ ...prev, [name]: numericValue === '' ? 0 : parseInt(numericValue, 10) }));
    };

    const handleConversionEstimatorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        if (name === 'conversionRate') {
            const sanitizedValue = value.replace(/[^0-9.]/g, '').replace(/(\..*?)\..*/g, '$1');
            setConversionEstimatorParams(prev => ({ ...prev, [name]: sanitizedValue }));
        } else {
            const numericValue = value.replace(/[^0-9]/g, '');
            setConversionEstimatorParams(prev => ({ ...prev, [name]: numericValue === '' ? 0 : parseInt(numericValue, 10) }));
        }
    };


    const handleQuickSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const presetId = e.target.value;
        setSelectedPreset(presetId);
        if (presetId) {
            const selected = presets.find(p => p.id === presetId);
            if (selected) {
                setParams(prev => ({ ...defaultParams, ...selected.data }));
            }
        } else {
            setParams(defaultParams);
        }
    };
    
    const handleAddPreset = () => {
        if (!newPresetName.trim()) {
            alert('請為方案命名。');
            return;
        }
        const newPreset: Preset = {
            id: Date.now().toString(),
            name: newPresetName,
            data: {
                 profitRateB: params.profitRateB,
                 guaranteeAmount: params.guaranteeAmount,
                 thresholdAmount: params.thresholdAmount,
                 upgradedProfitRate: params.upgradedProfitRate,
                 bonusAmount: params.bonusAmount,
                 kolPrice: params.kolPrice,
                 normalPrice: params.normalPrice
            }
        };
        setPresets(prev => [...prev, newPreset]);
        setNewPresetName('');
        setSelectedPreset(newPreset.id);
    };

    const handleDeletePreset = () => {
        if (!selectedPreset) {
            alert('請先選擇一個要刪除的方案。');
            return;
        }

        const deletedPresetWasDefault = initialPresetIds.includes(selectedPreset);
        const newPresets = presets.filter(p => p.id !== selectedPreset);

        if (newPresets.length === 0 && deletedPresetWasDefault) {
            setPresets(initialPresets);
        } else {
            setPresets(newPresets);
        }
        
        setSelectedPreset('');
        setParams(defaultParams);
    };


    const renderTable = (data: CalculationResult, isExample = false) => {
        const shouldCollapse = !isExample;
        const threshold = 300000;

        const alwaysVisibleRows = shouldCollapse ? data.filter(row => row.revenue < threshold) : data;
        const collapsibleRows = shouldCollapse ? data.filter(row => row.revenue >= threshold) : [];
        const colSpan = showComparison ? 7 : 4;
        
        const planAHeader = `方案A (20%)`;
        const planBHeader = `方案B (15%${params.guaranteeAmount > 0 ? "+保底" : ""})`;
        const planCHeader = `方案C (10%+加碼)`;

        const getPlanExplanations = (row: ScenarioResult, planKey: 'mainResult' | 'planA' | 'planB' | 'planC'): string[] => {
            const explanations: string[] = [];

            if (planKey === 'mainResult') {
                const { profitRateB, upgradedProfitRate, thresholdAmount, guaranteeAmount, bonusAmount } = params;
                const isThresholdMet = thresholdAmount > 0 && row.revenue >= thresholdAmount;
                const profitBeforeModifiers = row.revenue * (isThresholdMet ? upgradedProfitRate / 100 : profitRateB / 100);
                const isGuaranteeApplied = guaranteeAmount > 0 && profitBeforeModifiers < guaranteeAmount;

                if (isGuaranteeApplied) explanations.push("因保底機制");
                else if (isThresholdMet && upgradedProfitRate > profitRateB) explanations.push("因達到門檻金額");
                if (bonusAmount > 0) explanations.push("因有加碼");
            } else if (planKey === 'planB') {
                 if (params.guaranteeAmount > 0 && row.planB.actual > row.planB.original) {
                    explanations.push("因保底機制");
                 }
            } else if (planKey === 'planC') {
                 if (row.planC.actual > row.planC.original) {
                    explanations.push("因有加碼");
                 }
            }

            return explanations;
        };
        
        const ResultCell = ({ result, explanations }: { result: { actual: number, original: number }, explanations: string[] }) => (
            <div className="flex items-center justify-start">
                <div>
                    <div className="text-lg font-bold text-gray-800">${formatNumber(result.actual)}</div>
                    <div className="text-sm text-gray-400">${formatNumber(result.original)}</div>
                </div>
                <InfoTooltip explanations={explanations} />
            </div>
        );


        const renderRow = (row: ScenarioResult, key: string) => (
            <tr key={key} className={`border-b border-gray-200 ${row.isBreakeven ? 'bg-indigo-50' : 'hover:bg-gray-50'}`}>
                <td className="text-left py-4 px-6">
                    <div className="flex items-center">
                        <span className={row.isBreakeven ? 'font-bold text-indigo-700 text-lg' : 'font-medium'}>${formatNumber(row.revenue)}</span>
                        {row.isBreakeven && (
                            <span
                                className="ml-3 text-xs font-semibold bg-indigo-200 text-indigo-800 px-2 py-0.5 rounded-full cursor-pointer hover:bg-indigo-300 transition-colors"
                                onClick={(e: React.MouseEvent<HTMLSpanElement>) => {
                                    e.stopPropagation();
                                    const tooltipWidth = 256; // w-64 in pixels
                                    setTooltipInfo({
                                        visible: true,
                                        data: params,
                                        position: { top: e.clientY + 10, left: e.clientX - (tooltipWidth / 2) }
                                    });
                                }}
                            >
                                保底平衡點
                            </span>
                        )}
                    </div>
                </td>
                <td className="text-left py-4 px-6 font-medium">{formatNumber(row.estimatedSales)}</td>
                <td className="text-left py-4 px-6">
                   <ResultCell result={row.mainResult} explanations={getPlanExplanations(row, 'mainResult')} />
                </td>
                {showComparison && (
                    <>
                        <td className="text-left py-4 px-6 bg-slate-50 border-l border-gray-200">
                             <ResultCell result={row.planA} explanations={getPlanExplanations(row, 'planA')} />
                        </td>
                        <td className="text-left py-4 px-6 bg-slate-50">
                             <ResultCell result={row.planB} explanations={getPlanExplanations(row, 'planB')} />
                        </td>
                        <td className="text-left py-4 px-6 bg-slate-50">
                             <ResultCell result={row.planC} explanations={getPlanExplanations(row, 'planC')} />
                        </td>
                    </>
                )}
                <td className="text-right py-4 px-6"></td>
            </tr>
        );

        return (
            <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-full bg-white">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="text-left py-3 px-6 font-semibold text-sm text-gray-600 uppercase tracking-wider">業績級距</th>
                            <th className="text-left py-3 px-6 font-semibold text-sm text-gray-600 uppercase tracking-wider">預計銷售(支)</th>
                            <th className="text-left py-3 px-6 font-semibold text-sm text-gray-600 uppercase tracking-wider">輸出結果 (KOL實拿)</th>
                           {showComparison ? (
                                <>
                                    <th className="relative text-left py-3 px-6 font-semibold text-sm text-gray-600 uppercase tracking-wider bg-slate-50 border-l border-gray-200">
                                        <button
                                            onClick={() => setShowComparison(false)}
                                            className="absolute top-1/2 left-0 transform -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 flex items-center justify-center bg-white border-2 border-gray-300 rounded-full shadow-lg hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-500"
                                            aria-label="收合比較"
                                        >
                                            <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path></svg>
                                        </button>
                                        <span className="pl-4">{planAHeader}</span>
                                    </th>
                                    <th className="text-left py-3 px-6 font-semibold text-sm text-gray-600 uppercase tracking-wider bg-slate-50">{planBHeader}</th>
                                    <th className="text-left py-3 px-6 font-semibold text-sm text-gray-600 uppercase tracking-wider bg-slate-50">{planCHeader}</th>
                                    <th className="text-right py-3 px-6"></th>
                                </>
                            ) : (
                                <th className="text-right py-3 px-6 font-semibold text-sm">
                                    <button
                                        onClick={() => setShowComparison(true)}
                                        className="font-semibold text-indigo-600 hover:text-indigo-800 focus:outline-none whitespace-nowrap"
                                    >
                                        比較更多方案
                                    </button>
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody className="text-gray-700">
                        {alwaysVisibleRows.map((row, index) => renderRow(row, `visible-${index}`))}

                        {showMoreResults && collapsibleRows.map((row, index) => renderRow(row, `collapsible-${index}`))}

                        {shouldCollapse && collapsibleRows.length > 0 && (
                            <tr className="border-t">
                                <td colSpan={colSpan} className="text-center p-0">
                                    <button
                                        onClick={() => setShowMoreResults(prev => !prev)}
                                        className="w-full py-2 px-4 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 transition-colors duration-150"
                                        aria-expanded={showMoreResults}
                                    >
                                        {showMoreResults ? '收合' : '展開更多'}
                                        <svg
                                            className={`inline-block w-4 h-4 ml-1 transform transition-transform ${showMoreResults ? 'rotate-180' : ''}`}
                                            xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"
                                        >
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                        </svg>
                                    </button>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        );
    };

    const requiredRevenue = projectionParams.rate > 0
        ? (projectionParams.guarantee + projectionParams.bonus) / (projectionParams.rate / 100)
        : 0;
    
    const profitShareAmount = forwardCalcParams.revenue * (forwardCalcParams.rate / 100);
    const kolActualTake = Math.max(profitShareAmount, forwardCalcParams.guarantee) + forwardCalcParams.bonus;

    const conversionRateNum = parseFloat(conversionEstimatorParams.conversionRate) || 0;
    const estimatedUnits = Math.round(conversionEstimatorParams.viewCount * (conversionRateNum / 100));
    const estimatedRevenue = estimatedUnits * conversionEstimatorParams.unitPrice;

    
    return (
        <div className="container mx-auto p-4 md:p-8 font-sans">
            {tooltipInfo.visible && <BreakevenTooltip info={tooltipInfo} onClose={() => setTooltipInfo(prev => ({ ...prev, visible: false, data: null }))} />}
            <header className="text-center mb-8">
                <h1 className="text-4xl font-bold text-gray-800">KOL 分潤試算</h1>
                <p className="text-gray-500 mt-2">輸入合作條件，快速比較不同方案下的收益</p>
            </header>
            
            <div className="bg-white p-6 rounded-xl shadow-lg mb-8">
                <h2 className="text-2xl font-bold text-gray-700 mb-4 flex items-center cursor-pointer" onClick={() => setShowExample(!showExample)}>
                    <svg className={`w-6 h-6 mr-2 transform transition-transform ${showExample ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path></svg>
                    範例說明
                </h2>
                {showExample && (
                    <div className="space-y-4 text-gray-600 mt-4">
                        <p>此工具能幫助您快速評估不同分潤方案。以下是使用預設值（分潤率15%、保底$25,000、門檻$200,000、升級分潤率20%）計算的結果範例：</p>
                        {renderTable(exampleResults, true)}
                    </div>
                )}
            </div>

            <div className="space-y-8">
                <div className="bg-white p-6 rounded-xl shadow-lg">
                    <h2 className="text-2xl font-bold text-gray-700 mb-4">輸入條件</h2>
                    <div className="border-b border-gray-200 mb-4">
                        <nav className="-mb-px flex space-x-6">
                             <button onClick={() => setActiveTab('manual')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'manual' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>
                                手動輸入
                            </button>
                            <button onClick={() => setActiveTab('paste')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'paste' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>
                                貼上內容
                            </button>
                        </nav>
                    </div>

                    {activeTab === 'paste' ? (
                        <div className="space-y-4">
                            <textarea
                                className="w-full h-64 p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                                placeholder="請在此貼上KOL條件內容..."
                                value={textInput}
                                onChange={(e) => setTextInput(e.target.value)}
                            />
                            <button onClick={handleParse} className="w-full bg-indigo-600 text-white font-bold py-3 px-4 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors">
                                解析並計算
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="bg-slate-100 p-4 rounded-lg">
                                <h3 className="font-semibold text-gray-600 mb-3">快速方案管理</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
                                   <select value={selectedPreset} onChange={handleQuickSelect} className="w-full p-2 border border-gray-300 rounded-md focus:ring-indigo-500 focus:border-indigo-500">
                                       <option value="">選擇快速方案...</option>
                                       {presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                   </select>
                                    <button onClick={handleDeletePreset} disabled={!selectedPreset} className="w-full sm:w-auto bg-red-500 text-white font-semibold py-2 px-3 rounded-md hover:bg-red-600 disabled:bg-gray-300 disabled:cursor-not-allowed">刪除所選</button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 mt-3">
                                    <input type="text" value={newPresetName} onChange={(e) => setNewPresetName(e.target.value)} placeholder="新方案名稱" className="w-full p-2 border border-gray-300 rounded-md focus:ring-indigo-500 focus:border-indigo-500" />
                                    <button onClick={handleAddPreset} className="w-full sm:w-auto bg-green-500 text-white font-semibold py-2 px-3 rounded-md hover:bg-green-600">儲存方案</button>
                                </div>
                            </div>
                            
                            <div className="space-y-4 pt-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">分潤率 (%)</label>
                                        <input type="text" name="profitRateB" value={params.profitRateB} onChange={handleParamChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">保底金額 ($)</label>
                                        <input type="text" name="guaranteeAmount" 
                                            value={focusedField?.form === 'params' && focusedField?.field === 'guaranteeAmount' ? (params.guaranteeAmount || '') : formatNumber(params.guaranteeAmount)} 
                                            onChange={handleParamChange} 
                                            onFocus={(e) => setFocusedField({ form: 'params', field: e.target.name })}
                                            onBlur={() => setFocusedField(null)}
                                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">製片加碼金額 ($)</label>
                                        <input type="text" name="bonusAmount" 
                                            value={focusedField?.form === 'params' && focusedField?.field === 'bonusAmount' ? (params.bonusAmount || '') : formatNumber(params.bonusAmount)} 
                                            onChange={handleParamChange} 
                                            onFocus={(e) => setFocusedField({ form: 'params', field: e.target.name })}
                                            onBlur={() => setFocusedField(null)}
                                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">達標門檻 ($)</label>
                                        <input type="text" name="thresholdAmount" 
                                            value={focusedField?.form === 'params' && focusedField?.field === 'thresholdAmount' ? (params.thresholdAmount || '') : formatNumber(params.thresholdAmount)} 
                                            onChange={handleParamChange}
                                            onFocus={(e) => setFocusedField({ form: 'params', field: e.target.name })}
                                            onBlur={() => setFocusedField(null)}
                                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700">手把KOL售價 ($)</label>
                                        <input type="text" name="kolPrice" 
                                            value={focusedField?.form === 'params' && focusedField?.field === 'kolPrice' ? (params.kolPrice || '') : formatNumber(params.kolPrice)} 
                                            onChange={handleParamChange}
                                            onFocus={(e) => setFocusedField({ form: 'params', field: e.target.name })}
                                            onBlur={() => setFocusedField(null)}
                                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">分潤升級率 (%)</label>
                                        <input type="text" name="upgradedProfitRate" value={params.upgradedProfitRate} onChange={handleParamChange} className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700">手把正常售價 ($)</label>
                                        <input type="text" name="normalPrice" 
                                            value={focusedField?.form === 'params' && focusedField?.field === 'normalPrice' ? (params.normalPrice || '') : formatNumber(params.normalPrice)}
                                            onChange={handleParamChange}
                                            onFocus={(e) => setFocusedField({ form: 'params', field: e.target.name })}
                                            onBlur={() => setFocusedField(null)}
                                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
                <div className="bg-white p-6 rounded-xl shadow-lg">
                    <div className="flex justify-between items-start mb-4">
                        <h2 className="text-2xl font-bold text-gray-700">輸出結果</h2>
                        <div className="text-right text-xs text-gray-500 space-y-1 pt-1">
                            <p><span className="font-bold text-gray-800">黑體字</span>：KOL實收金額</p>
                            <p><span className="text-gray-400">灰體小字</span>：原始金額</p>
                            <p>差異請見資訊符號 (i)</p>
                        </div>
                    </div>
                    {renderTable(results, false)}
                </div>

                <div className="bg-white p-6 rounded-xl shadow-lg">
                    <h2 className="text-2xl font-bold text-gray-700 mb-4">業績回推</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">保底金額 ($)</label>
                            <input
                                type="text"
                                name="guarantee"
                                value={focusedField?.form === 'projection' && focusedField?.field === 'guarantee' ? (projectionParams.guarantee || '') : formatNumber(projectionParams.guarantee)}
                                onChange={handleProjectionChange}
                                onFocus={(e) => setFocusedField({ form: 'projection', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">製片加碼金額 ($)</label>
                            <input
                                type="text"
                                name="bonus"
                                value={focusedField?.form === 'projection' && focusedField?.field === 'bonus' ? (projectionParams.bonus || '') : formatNumber(projectionParams.bonus)}
                                onChange={handleProjectionChange}
                                onFocus={(e) => setFocusedField({ form: 'projection', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">分潤率 (%)</label>
                            <input
                                type="text"
                                name="rate"
                                value={projectionParams.rate}
                                onChange={handleProjectionChange}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                    </div>
                    <div className="mt-4 p-4 bg-indigo-50 rounded-lg text-sm text-gray-800 text-center">
                        <p>
                            保底金額為 <span className="font-bold text-indigo-600">${formatNumber(projectionParams.guarantee)}</span>、
                             加碼金為 <span className="font-bold text-indigo-600">${formatNumber(projectionParams.bonus)}</span>、
                            分潤為 <span className="font-bold text-indigo-600">{projectionParams.rate}%</span> 時，
                            業績至少要達到 <span className="font-bold text-lg text-green-700">${formatNumber(requiredRevenue)}</span>
                        </p>
                    </div>
                </div>
                
                <div className="bg-white p-6 rounded-xl shadow-lg">
                    <h2 className="text-2xl font-bold text-gray-700 mb-4">業績正算</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                         <div>
                            <label className="block text-sm font-medium text-gray-700">本檔業績 ($)</label>
                            <input
                                type="text"
                                name="revenue"
                                value={focusedField?.form === 'forward' && focusedField?.field === 'revenue' ? (forwardCalcParams.revenue || '') : formatNumber(forwardCalcParams.revenue)}
                                onChange={handleForwardCalcChange}
                                onFocus={(e) => setFocusedField({ form: 'forward', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">保底金額 ($)</label>
                            <input
                                type="text"
                                name="guarantee"
                                value={focusedField?.form === 'forward' && focusedField?.field === 'guarantee' ? (forwardCalcParams.guarantee || '') : formatNumber(forwardCalcParams.guarantee)}
                                onChange={handleForwardCalcChange}
                                onFocus={(e) => setFocusedField({ form: 'forward', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">製片加碼金額 ($)</label>
                            <input
                                type="text"
                                name="bonus"
                                value={focusedField?.form === 'forward' && focusedField?.field === 'bonus' ? (forwardCalcParams.bonus || '') : formatNumber(forwardCalcParams.bonus)}
                                onChange={handleForwardCalcChange}
                                onFocus={(e) => setFocusedField({ form: 'forward', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">分潤率 (%)</label>
                            <input
                                type="text"
                                name="rate"
                                value={forwardCalcParams.rate}
                                onChange={handleForwardCalcChange}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                    </div>
                    <div className="mt-4 p-4 bg-indigo-50 rounded-lg text-sm text-gray-800 text-center">
                        <p>
                            業績為 <span className="font-bold text-indigo-600">${formatNumber(forwardCalcParams.revenue)}</span> 時，
                            分潤金額為 <span className="font-bold text-indigo-600">${formatNumber(profitShareAmount)}</span>
                            (<span className="text-xs">{formatNumber(forwardCalcParams.revenue)} x {forwardCalcParams.rate}%</span>)，
                            保底金額為 <span className="font-bold text-indigo-600">${formatNumber(forwardCalcParams.guarantee)}</span>、
                            加碼金為 <span className="font-bold text-indigo-600">${formatNumber(forwardCalcParams.bonus)}</span>，
                            KOL實收 <span className="font-bold text-lg text-green-700">${formatNumber(kolActualTake)}</span>
                        </p>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-lg">
                    <h2 className="text-2xl font-bold text-gray-700 mb-4">觀看數推算</h2>

                    <div className="mb-4">
                        <button onClick={() => setShowConversionInfo(!showConversionInfo)} className="flex items-center text-sm font-semibold text-gray-600 hover:text-gray-800 focus:outline-none">
                            說明
                            <svg className={`w-4 h-4 ml-1 transform transition-transform ${showConversionInfo ? 'rotate-180' : ''}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>
                        {showConversionInfo && (
                            <div className="mt-2 p-3 bg-slate-50 rounded-lg text-xs text-gray-600 space-y-2 border border-slate-200">
                                <p className="font-semibold">轉換強KOL：轉換率約5%x5%＝0.25%</p>
                                <p className="font-semibold">轉換弱KOL：轉換率約1%x3%＝0.03%</p>
                                <div className="pt-2 mt-2 border-t border-slate-200">
                                    <p className="font-bold">範例</p>
                                    <p>阿月：11萬觀看、工作階段約5000、轉換數約300、觀看轉換率約0.25%</p>
                                    <p>月光光：14萬觀看、工作階段約1435、轉換數約48、觀看轉換率約0.03%</p>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">觀看數</label>
                            <input
                                type="text"
                                name="viewCount"
                                value={focusedField?.form === 'conversion' && focusedField?.field === 'viewCount' ? (conversionEstimatorParams.viewCount || '') : formatNumber(conversionEstimatorParams.viewCount)}
                                onChange={handleConversionEstimatorChange}
                                onFocus={(e) => setFocusedField({ form: 'conversion', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <div className="flex justify-between items-center">
                                <label className="block text-sm font-medium text-gray-700">轉換率 (%)</label>
                                <div className="space-x-2">
                                    <button
                                        onClick={() => setConversionEstimatorParams(prev => ({ ...prev, conversionRate: '0.25' }))}
                                        className="px-2 py-1 text-xs font-semibold text-green-700 bg-green-100 rounded-md hover:bg-green-200 transition-colors"
                                        aria-label="Set strong conversion rate"
                                    >
                                        強
                                    </button>
                                    <button
                                        onClick={() => setConversionEstimatorParams(prev => ({ ...prev, conversionRate: '0.03' }))}
                                        className="px-2 py-1 text-xs font-semibold text-yellow-700 bg-yellow-100 rounded-md hover:bg-yellow-200 transition-colors"
                                        aria-label="Set weak conversion rate"
                                    >
                                        弱
                                    </button>
                                </div>
                            </div>
                            <input
                                type="text"
                                name="conversionRate"
                                value={conversionEstimatorParams.conversionRate}
                                onChange={handleConversionEstimatorChange}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">手把單價 ($)</label>
                            <input
                                type="text"
                                name="unitPrice"
                                value={focusedField?.form === 'conversion' && focusedField?.field === 'unitPrice' ? (conversionEstimatorParams.unitPrice || '') : formatNumber(conversionEstimatorParams.unitPrice)}
                                onChange={handleConversionEstimatorChange}
                                onFocus={(e) => setFocusedField({ form: 'conversion', field: e.target.name })}
                                onBlur={() => setFocusedField(null)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                    </div>
                    <div className="mt-4 p-4 bg-indigo-50 rounded-lg text-sm text-gray-800 text-center">
                         <p>
                            觀看數為 <span className="font-bold text-indigo-600">{formatNumber(conversionEstimatorParams.viewCount)}</span> 時，
                            轉換率 <span className="font-bold text-indigo-600">{conversionEstimatorParams.conversionRate}%</span>，
                            預估手把數為 <span className="font-bold text-indigo-600">{formatNumber(estimatedUnits)}</span>，
                            預估業績為 <span className="font-bold text-lg text-green-700">${formatNumber(estimatedRevenue)}</span>
                        </p>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default App;