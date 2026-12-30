import {Dices,ClipboardPaste} from 'lucide-react';
import {recordStyleTest} from './lib/style-test.mjs';
import {styleEdit,styleComparison} from './lib/style-draw.mjs';
import TopbarMoreMenu,{AssetMenu,SkinButton} from './components/TopbarMoreMenu';
import useImageInspector from "./hooks/useImageInspector";
import {applyResultSeed,readResultRecipe,readResultSeed,resultRequestUrl} from './lib/result-recipe.mjs';
import {resultBlob} from './lib/image.mjs';
import ResultRecipePopover from './components/ResultRecipePopover';
import ShortcutHelpDialog from './components/ShortcutHelpDialog';
import ImageViewport, {ImageViewControls} from './components/ImageViewport';
import HistorySidebar from './components/HistorySidebar';
import GenerationLine from './components/GenerationLine';
import {generationWait} from './lib/generation-wait.mjs';
import GenerationCostBadge from './components/GenerationCostBadge';
import {generationEstimate} from './lib/generation-cost.mjs';
import usePromptLayout from './hooks/usePromptLayout';
import {openLocalFolder} from './lib/local-files.mjs';
import {changeGenerationMode,restoreGenerationMode,cleanComparisonMode} from './lib/generation-mode.mjs';
import {modelSpec,switchModel,isV45,requestModel,snapCharacterCoordinate,MAX_PRECISE_REFERENCES,supportsPreciseReference} from './lib/model-policy.mjs';
import ModelChooser from './components/ModelChooser';
import useReferenceDrafts from './hooks/useReferenceDrafts';
import useAppUpdate from './hooks/useAppUpdate';
import UpdateNotification from './components/UpdateNotification';
import {isPrecureSkin,ThemeGenerationKeepsake,ThemeCanvasFraming,ThemeDockDecoration,ThemeBrandMark,ThemeGenerateFrame} from './components/PrecureTheme';
import LLMExtension from './components/LLMExtension';
import './release-shell.css';
import ReleaseNotesDialog from './components/ReleaseNotesDialog';
import {RELEASE_NOTES,RELEASE_SEEN_KEY,needsReleaseNotes} from './lib/release-notes.mjs';
import AtlasWorkspace from './components/AtlasWorkspace';
const AtlasFavoritesPanel=lazy(()=>import('./components/AtlasFavoritesPanel'));
import DanbooruWorkspace from './components/DanbooruWorkspace';
import AgentSetupPanel from './components/AgentSetupPanel';
import ResetAnlasDialog from './components/ResetAnlasDialog';
import './workbench-update.css';
import useGenerationJob from './hooks/useGenerationJob';
import {mergeHistory} from './lib/history.mjs';
import ShareSettings from './components/ShareSettings';
import GlossaryPanel from './components/GlossaryPanel';
import './share.css';
import {saveBlob,shareBlob,saveGallery,isAndroid} from './lib/platform.mjs';
import {cleanSharingImage} from './lib/share-image.mjs';
import usePanelLayout from './hooks/usePanelLayout';
import {OpusBatchControls,OpusBatchResults} from './components/OpusBatch';
import {planOpusBatch} from './lib/opus-batch.mjs';
import useStudioConnection,{startupJSON} from './hooks/useStudioConnection';
import './connection.css';
import './gallery-nav.css';
import './inspector.css';
import PendingImage from './components/PendingImage';
import LoadingArtwork from './components/LoadingArtwork';
import useAppearance from './hooks/useAppearance';
import {isExstiaSkin,ExstiaInspectorArt,ExstiaGenerateBadge} from './components/ExstiaTheme';
import {ThemePromptHeader,ThemeInspectorArt,ThemeWorkbenchBanner,useNarrowWorkbench} from './components/WorkbenchTheme';
import {resolveLoadingSkin,CHARACTER_UI_SKINS,galSkin,swapPortrait} from './lib/loading-skins.mjs';
import CharacterPositionCanvas from './components/CharacterPositionCanvas';
import {TAG_MODE_KEY,TAG_SOURCE_KEY} from './lib/tag-suggestions.mjs';
import {readPromptTarget,writePromptTarget,promptElementId,isNegativeTarget} from './lib/prompt-targets.mjs';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  SlidersHorizontal,
  Image as ImageIcon,
  Download,
  Upload,
  Palette,
  History,
  Code2,
  X,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  CheckCircle2,
  LoaderCircle,
  PanelRightClose,
  PanelRightOpen,
  ImagePlus,
  FolderOpen,
  Plus,
  WandSparkles,
} from "lucide-react";
import PromptPanel from "./components/PromptPanel";
import SettingsPanel from "./components/SettingsPanel";
import ImageInput from "./components/ImageInput";
import InpaintHandoffCard from "./components/InpaintHandoffCard";
import ToolsPanel from "./components/ToolsPanel";
import ImageImportDialog from "./components/ImageImportDialog";
import { applyMetadata } from "./lib/metadata.mjs";
import { recoverParameterState } from "./lib/parameter-policy.mjs";
import {
  schema,
  defaults,
  resetParametersState,
  buildRequest,
  validateRequest,
  safePreview,
  exportPreset,
  stateFromPayload,
  parseObject,
} from "./lib/request.mjs";
import { Select, Toggle } from "./components/Fields";
import { resizeSource, readImageFile, createPreciseReference } from "./lib/image.mjs";
import {changeReferenceMode} from "./lib/reference-drafts.mjs";
import {danbooruImageUrl} from "./lib/danbooru.mjs";
import {useComparisons} from './hooks/useComparisons';
import {ComparisonControls,ComparisonBoard,ComparisonConfirmation} from './components/ComparisonPanel';
import {comparisonDefaults,disarmedComparisonConfig,variantState,COMPARISON_FIELDS} from './lib/comparison.mjs';
import FeatureDialog from './components/FeatureDialog';
import {api} from './lib/api.mjs';
import {recordCardUse} from './lib/card-usage.mjs';
import {cloneCharacterWithCards,cardSnapshot,insertCard,removeCard,rebaseCards,replaceRangeCards,validCards} from './lib/prompt-cards.mjs';
import "./styles.css";
import "./light-theme.css";
import './features.css';
import './cards.css';
import './card-shelf.css';
import './creation-ux.css';
import './appearance.css';
const AppearancePanel=lazy(()=>import('./components/AppearancePanel'));
import './position-layout.css';
import './workbench-themes.css';
import './triangle-themes.css';
import './character-ui.css';
import './panel-layout.css';
import './components/precure-theme.css';
import './components/exstia-theme.css';
import './studio-flow.css';
import PickDialog from './components/PickDialog';
import {GenerationFailure} from './components/GenerationProgress';
import ResultContext from './components/ResultContext';
import PrivacyGuard,{ShieldButton,usePrivacy} from './components/PrivacyGuard';
import {usePicks} from './hooks/usePicks';
import ShareExport from './components/ShareExport';
import './phase226.css';
import './gal-themes.css';
const StyleDraw=lazy(()=>import('./components/StyleDraw'));
const ReleaseCenter=lazy(()=>import('./components/ReleaseCenter').then(m=>({default:m.ReleaseCenter})));
const LibraryPanel=lazy(()=>import('./components/LibraryPanel'));
const GeneratedLibraryPanel=lazy(()=>import('./components/GeneratedLibraryPanel'));
const PhotoEditorDialog=lazy(()=>import('./components/PhotoEditorDialog'));
const AnlasPanel=lazy(()=>import('./components/AnlasPanel'));


function downloadJSON(value, name) {
  return saveBlob(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),name);
}
function initialState() {
  try {
    const original = localStorage.getItem("novelai-studio-v1") || "null";
    const saved = JSON.parse(original);
    if (saved?.version === 1) {
      const recovered = recoverParameterState({
        ...defaults(saved.state?.model),
        ...saved.state,
        parameterPolicyVersion: saved.state?.parameterPolicyVersion || 0,
      });
      if (recovered.changed) {
        try {
          for (const key of ["novelai-studio-before-parameter-recovery-v2", "novelai-studio-before-model-parameter-recovery-v1"])
            if (!localStorage.getItem(key)) localStorage.setItem(key, original);
        } catch {}
      }
      return restoreGenerationMode(recovered.state);
    }
  } catch {
    /* corrupted local preference */
  }
  return defaults();
}

export default function App() {
  const [state, setState] = useState(initialState),
    [tab, setTab] = useState("prompt"),
    [page, setPage] = useState("studio"),
    [mobile, setMobile] = useState("prompt"),
    [freshResult,setFreshResult] = useState(false),
    [historyPhase,setHistoryPhase] = useState("loading"),
    [historyError,setHistoryError] = useState(""),
    [history, setHistory] = useState([]),
    [historyNextCursor,setHistoryNextCursor] = useState(null),
    [historyLoadingMore,setHistoryLoadingMore] = useState(false),
    [selected, setSelected] = useState(null),
    [photoEditor,setPhotoEditor] = useState(null),
    [index, setIndex] = useState(0),
    [busy, setBusy] = useState(false),
    [pending,setPending] = useState(null),
    [viewPending,setViewPending] = useState(false),
    [viewSource,setViewSource] = useState(true),
    [editingPositions,setEditingPositions] = useState(false),
    [positionCharacter,setPositionCharacter] = useState(null),
    [suggestionMode,setSuggestionModeState] = useState(()=>{try{return localStorage.getItem(TAG_MODE_KEY)==='off'?'off':'local';}catch{return 'local';}}),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(() =>
      Object.keys(state.quarantinedParameters || {}).length
        ? `已隔离 ${Object.keys(state.quarantinedParameters).length} 个不兼容或未识别的旧参数；提示词、角色和正常设置已保留。`
        : "",
    ),
    [jsonOpen, setJsonOpen] = useState(false),
    [viewScale,setViewScale] = useState(null),
    [imageInteraction,setImageInteraction] = useState('pointer'),
    [sourceCompare,setSourceCompare] = useState(false),
    [viewerFocused,setViewerFocused] = useState(false),
    [elapsed, setElapsed] = useState(0),
    [toolImage, setToolImage] = useState(""),
    [streamEvents, setStreamEvents] = useState(0),
    [streamImage, setStreamImage] = useState(""),
    [settingsHidden, setSettingsHidden] = useState(
      () => localStorage.getItem("novelai-settings-hidden") === "true",
    ),
    [draggingImage, setDraggingImage] = useState(false),
    [savingImage, setSavingImage] = useState(false),
    [feature,setFeature] = useState(null),
    [cardSelection,setCardSelection] = useState(null),
    [savingCard,setSavingCard] = useState(false),
    [libraryRevision,setLibraryRevision] = useState(0),
    [anlas,setAnlas] = useState(null),
    [undoApply,setUndoApply] = useState(null),
    [showComparison,setShowComparison] = useState(true);
  const [opusBatch,setOpusBatch]=useState(()=>{try{return localStorage.getItem('lucifer-opus-batch-enabled-v1')==='true';}catch{return false;}});
  const [retryUnsent,setRetryUnsent]=useState(()=>{try{return localStorage.getItem('lucifer-retry-unsent-v1')==='true';}catch{return false;}});
  const [batchJob,setBatchJob]=useState(null),batchDelivered=useRef(new Set());
  const privacy=usePrivacy();
  const [shareSettings,setShareSettings]=useState(null),[basicMode,setBasicMode]=useState(true);
  const [releaseOpen,setReleaseOpen]=useState(()=>needsReleaseNotes(localStorage));
  function closeReleaseNotes(){try{localStorage.setItem(RELEASE_SEEN_KEY,RELEASE_NOTES.version);}catch{}setReleaseOpen(false);}
  const [inspectorTab,setInspectorTab]=useState(()=>{try{return localStorage.getItem('lucifer-inspector-tab-v1')==='history'?'history':'settings';}catch{return 'settings';}});
  useEffect(()=>{try{localStorage.setItem('lucifer-inspector-tab-v1',inspectorTab);}catch{}},[inspectorTab]);
  const [historyCollapsed,setHistoryCollapsed] = useState(()=>{try{return localStorage.getItem('lucifer-history-collapsed-v1')==='true';}catch{return false;}});
  const androidLayout=isAndroid();
  function toggleHistory(){const next=!historyCollapsed;setHistoryCollapsed(next);try{localStorage.setItem('lucifer-history-collapsed-v1',String(next));}catch{}}
  const [releaseCenterOpen,setReleaseCenterOpen]=useState(false);
  const appUpdate=useAppUpdate();
  const [resetAnlas,setResetAnlas]=useState(false);
  useEffect(()=>{if(!notice||error||/^已隔离/.test(notice)||(undoApply&&!/^(已保存到|图片已保存在)/.test(notice)))return;const timer=setTimeout(()=>setNotice(''),3000);return()=>clearTimeout(timer);},[notice,error,undoApply]);
  const connection=useStudioConnection();
  useEffect(()=>{
    let live=true;
    api('/api/settings').then(config=>{
      if(!live)return;
      setShareSettings(config);
      setBasicMode(config.beginner);
    }).catch(e=>{if(live)setError(e.message);});
    return()=>{live=false;};
  },[]);
  // A hidden startup dialog would still take modal focus away from the clock.
  useEffect(()=>{
    if(privacy.covered||releaseOpen||!shareSettings||shareSettings.tutorialComplete)return;
    if(localStorage.getItem('lucifer-share-setup-seen-v1'))return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    setFeature({type:'settings',initialTab:'connection'});
  },[privacy.covered,releaseOpen,shareSettings]);
  function settingsSaved(config){setShareSettings(config);setBasicMode(config.beginner);connection.checkConnection();api('/api/anlas').then(setAnlas).catch(()=>{});}
  function translationSource(){const choice=promptSelection.current,target=readPromptTarget(editState,choice.field||'prompt');const text=target?.text??editState.prompt;return choice.end>choice.start?text.slice(choice.start,choice.end):text;}
  async function switchBasic(){const next=!basicMode;setBasicMode(next);try{const config=await api('/api/settings',{method:'POST',body:{beginner:next}});setShareSettings(config);}catch(e){setBasicMode(!next);setError(e.message);}}

  const {status}=connection;
  const historyLoad=useRef(null),historyStripRef=useRef(null),wasServerBusy=useRef(false);
  const {appearance,updateAppearance,appearanceError}=useAppearance();
  const artworkTheme=galSkin(appearance.workbenchSkin);
  const alternatePortrait=!!appearance.alternatePortraits?.includes(appearance.workbenchSkin);
  const narrowWorkbench=useNarrowWorkbench();
  useEffect(()=>{if(!narrowWorkbench||mobile==='canvas'||busy)setFreshResult(false);},[narrowWorkbench,mobile,busy]);
  const imageViewer=useRef(null),internalImageDrag=useRef(null);
  const IMAGE_DRAG_TYPE='application/x-lucifer-result-image';
  const panelLayout=usePanelLayout({hidden:settingsHidden,narrow:narrowWorkbench,page,paused:viewerFocused});
  useEffect(()=>{if(page!=='studio')setViewerFocused(false);},[page]);
  useEffect(()=>{if(!viewerFocused)return;const escape=event=>{if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('[role="dialog"],dialog[open],.modal-overlay')){setViewerFocused(false);event.preventDefault();}};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[viewerFocused]);
  const promptLayout=usePromptLayout();
  const lastLoadingSkin=useRef('');
  const pendingAppearance=appearance.loadingSkin==='random'?{...appearance,loadingSkin:pending?.loadingSkin||'claire-noire'}:appearance;
  const followResults = useRef(true),
    busyRef = useRef(false),
    importRef = useRef(null),
    imageImportRef = useRef(null),
    dragDepth = useRef(0),
    generationRef = useRef(null),
    dialogRef = useRef(null),
    promptSelection=useRef({id:'positive',label:'正面提示词',start:0,end:0}),
    cardTransaction=useRef(null),cardHistory=useRef(new Map()),latestEditor=useRef(null);
  const picks=usePicks();
  const [arrivals,setArrivals]=useState(null),[recovering,setRecovering]=useState(false);
  const [privacyOpen,setPrivacyOpen]=useState(false);
  const comparison=useComparisons(state,setState,{
    pickSessionId:picks.activeId,cacheOnly:privacy.cacheOnly,
    onError:setError,onResult:acceptResult,
    pricingPolicy:anlas?.pricingPolicy||'opus',calibrations:anlas?.calibrations||[],
    onAdopt:(next,result)=>{
      replaceWorkbench(next,'已采用对照方案，未提交生成。');
      if(result)selectBatchResult(history.find(h=>h.id===result.id)||result);
    },
    onShowBoard:({started})=>{
      followResults.current=started;
      setViewPending(false);setShowComparison(true);setEditingPositions(false);
      setMobile('canvas');
    }
  });
  const editState=comparison.effective;
  useEffect(()=>{
    if(comparison.record&&!comparison.busy)api('/api/anlas').then(setAnlas).catch(()=>{});
  },[comparison.record?.status,comparison.busy]);
  const [testRecords,setTestRecords]=useState([]);
  const testInFlight=useRef(false);
  const remoteJob=useGenerationJob({enabled:!!status?.generationJobs,activeId:status?.activeGeneration?.id,onUpdate:receiveJob,onError:(message,meta)=>{updateWorkshopJob(meta,{status:'failed',error:{message,billingUnknown:true}});busyRef.current=false;setBusy(false);if(testInFlight.current){testInFlight.current=false;setTestRecords(items=>items.map(t=>t.running?{...t,running:false,error:message}:t));return;}setError(message);setPending(p=>p?{...p,status:'failed',error:message}:null);}});
  function updateWorkshopJob(meta,job){
    if(meta?.workshopKey)setPhotoEditor(open=>open?.key===meta.workshopKey?{...open,job}:open);
  }
  function receiveJob(job,meta){
    updateWorkshopJob(meta,job);
    const running=['queued','running','stopping'].includes(job.status);busyRef.current=running;setBusy(running);
    if(!running&&['gateway_connect_timeout','gateway_connection_error','gateway_timeout','gateway_busy','gateway_cooldown','request_cancelled'].includes(job.error?.code))connection.reportGatewayFailure(job.error.message);
    if(job.status==='success')connection.reportGatewaySuccess();
    if(meta?.styleTest){
      testInFlight.current=running;
      setTestRecords(old=>recordStyleTest(old,meta.styleTest,job));
      if(!running){
        refreshHistory();
        connection.checkLocal();
        api('/api/anlas').then(setAnlas).catch(()=>{});
      }
      return;
    }
    if(!running&&job.status!=='success')api('/api/anlas').then(setAnlas).catch(()=>{});
    if(!running&&job.error&&selected?.images?.[index])setViewPending(false);
    if(job.batch){
      setBatchJob(job);try{localStorage.setItem('lucifer-last-opus-batch-v1',job.id);}catch{}
      for(const item of job.batch.items){if(item.result?.images?.length&&!batchDelivered.current.has(`${job.id}:${item.index}`)){batchDelivered.current.add(`${job.id}:${item.index}`);acceptResult(item.result);}}
      if(running){setPending(old=>({...job,status:'running',startedAt:job.createdAt,loadingSkin:old?.id===job.id?old.loadingSkin:meta.loadingSkin||'classic'}));if(!job.batch.items.some(i=>i.result?.images?.length)&&followResults.current){setViewPending(true);setShowComparison(false);}}
      else{setPending(job.error?{...job,status:'failed',failure:job.error,error:job.error.message}:null);if(job.error)setError(job.error.message);if(job.status==='stopped')setNotice('已停止后续图片，已完成的结果仍可查看和保存。');refreshHistory();connection.checkLocal();}
      setStreamEvents(job.streamEvents||0);setStreamImage(job.preview||'');return;
    }
    if(running){setPending(old=>({...job,status:'running',startedAt:job.createdAt,loadingSkin:old?.id===job.id?old.loadingSkin:meta.loadingSkin||resolveLoadingSkin(appearance.loadingSkin,lastLoadingSkin.current)}));setStreamEvents(job.streamEvents||0);setStreamImage(job.preview||'');if(!pending&&followResults.current){setViewPending(true);setShowComparison(false);}}
    else if(job.status==='success'){acceptResult(job.result);setPending(null);}
    else{const message=(job.error?.message||'本次没有取得最终回执')+(job.error?.requestId?` · 请求 ${job.error.requestId}`:'');setError(message);setPending(old=>({...job,status:'failed',startedAt:job.createdAt,loadingSkin:old?.loadingSkin||meta.loadingSkin||'classic',error:message,failure:job.error,billingUnknown:job.error?.billingUnknown,failureCode:job.error?.code}));}
    if(!running){refreshHistory();connection.checkLocal();}
  }
  useEffect(()=>{let cancelled=false;let id;try{id=localStorage.getItem('lucifer-last-opus-batch-v1');}catch{}if(/^[a-f0-9-]{36}$/.test(id||''))api('/api/generation-jobs/'+id).then(job=>{let remembered;try{remembered=localStorage.getItem('lucifer-last-opus-batch-v1');}catch{}if(!cancelled&&job.batch&&remembered===id)setBatchJob(current=>current||job);}).catch(()=>{});return()=>{cancelled=true;};},[]);
  function dismissBatchResults(){if(!batchJob||['queued','running','stopping'].includes(batchJob.status))return;setBatchJob(null);try{if(localStorage.getItem('lucifer-last-opus-batch-v1')===batchJob.id)localStorage.removeItem('lucifer-last-opus-batch-v1');}catch{}}
  function changeOpusBatch(value){setOpusBatch(value);try{localStorage.setItem('lucifer-opus-batch-enabled-v1',String(value));}catch{}}
  function changeRetryUnsent(value){
    setRetryUnsent(value);
    try{localStorage.setItem('lucifer-retry-unsent-v1',String(value));}catch{}
  }
  function selectBatchResult(result){followResults.current=false;setEditingPositions(false);setViewPending(false);setViewSource(false);setShowComparison(false);setSelected(result);setIndex(0);imageViewer.current?.fit();}
  const lastSuggestionMode=useRef('local');
  useEffect(()=>{try{localStorage.setItem(TAG_MODE_KEY,suggestionMode);localStorage.setItem(TAG_SOURCE_KEY,'local');}catch{}},[suggestionMode]);
  function setSuggestionMode(mode){setSuggestionModeState(mode==='off'?'off':'local');}
  function positionCharacterOnCanvas(id){update('coords',true);setPositionCharacter(id);setEditingPositions(true);setMobile('canvas');}
  function moveCharacter(id,point){comparison.setEffective(s=>{const pos=isV45(requestModel(s))?Object.fromEntries(Object.entries(point).map(([key,value])=>[key,snapCharacterCoordinate(value)])):point;return {...s,characters:s.characters.map(c=>c.id===id?{...c,...pos}:c)};});}
  function addCharacter(){const max=modelSpec(requestModel(editState)).webCapabilities.maxCharacters;if(editState.characters.length>=max){setError(`当前模型最多支持 ${max} 个角色。`);return;}update('characters',[...editState.characters,{id:crypto.randomUUID(),prompt:'',negative:'',x:.5,y:.5,enabled:true}]);setTab('characters');setMobile('prompt');}
  function changeModel(id){comparison.disarm();setState(s=>recoverParameterState(switchModel(s,id)).state);setEditingPositions(false);setNotice('已切换到 '+modelSpec(id).name+'；精准参考图已保留，未提交生成。');}
  useReferenceDrafts(state,setState,setError);
  useEffect(()=>{if(!editState.coords)setEditingPositions(false);},[editState.coords]);
  useEffect(()=>{setViewSource(true);},[state.mode,state.source]);
  latestEditor.current={state:editState,variant:comparison.config.enabled?comparison.variant:'A',apply:comparison.setEffective};
  useEffect(()=>{setError('');},[feature?.type]);
  useEffect(()=>{api('/api/anlas').then(setAnlas).catch(()=>{});},[]);
  function exitImageMode(removeInput=false){setState(s=>changeGenerationMode(removeInput?{...s,source:'',mask:''}:s,'generate'));comparison.setConfig(c=>cleanComparisonMode(c,'generate'));setViewSource(false);setViewPending(false);setEditingPositions(false);setNotice(removeInput?'已移除输入图，返回文生图；提示词和其他参数保留。':'已返回文生图；提示词和参数保留，输入图仍留在当前窗口。');}
  const update = (key, value, inputType='',range) => comparison.setEffective(s => {
    const target=readPromptTarget(s,key);
    if(!target)return {...s,[key]:value};
    const before=target.text,cards=validCards(target.cards,before,key);
    const historyKey=(comparison.config.enabled?comparison.variant:'A')+':'+key;
    const history=cardHistory.current.get(historyKey)||new Map();history.set(before,structuredClone(cards));
    const transaction=cardTransaction.current;
    let nextCards=transaction?.field===key&&transaction.text===value?transaction.cards:
      ['historyUndo','historyRedo'].includes(inputType)&&history.has(value)?structuredClone(history.get(value)):rebaseCards(before,value,cards,range);
    if(transaction?.field===key)cardTransaction.current=null;
    history.set(value,structuredClone(nextCards));while(history.size>40)history.delete(history.keys().next().value);cardHistory.current.set(historyKey,history);
    return writePromptTarget(s,key,value,nextCards);
  });
  async function recoverImage(job){
    if(recovering)return;
    const id=(job.failure||job.error)?.recoveryId;
    if(!id)return;
    setRecovering(true);
    try{
      const entry=await api('/api/recover-result',{method:'POST',body:{id}});
      if(entry.id!==id||!entry.images?.length)throw Error('补存回执不匹配，请核对历史。');
      if(job.id)setPending(current=>current?.id===job.id?null:current);
      setError('');setNotice('补存成功，未重新提交生成。');
      if(!job.id&&!entry.comparison&&selected)followResults.current=false;
      if(entry.comparison&&comparison.record&&entry.comparison.groupId===comparison.record.id){
        await comparison.load(comparison.record.id);
        setHistory(items=>mergeHistory(items,[entry]));
        void picks.refresh();
        api('/api/anlas').then(setAnlas).catch(()=>{});
      }else{
        if(entry.batch?.id){
          const updated=await api('/api/generation-jobs/'+entry.batch.id).catch(()=>null);
          if(updated)setBatchJob(old=>old?.id===updated.id?updated:old);
        }
        acceptResult(entry);
      }
    }catch(e){setError(e.message);}
    finally{setRecovering(false);void connection.checkLocal();}
  }
  function acceptResult(result){
    if(picks.activeId)void picks.refresh();
    if(!followResults.current&&result.images?.length)setArrivals(old=>({latest:result,count:(old?.count||0)+result.images.length}));
    if(followResults.current){
      setFreshResult(narrowWorkbench&&mobile!=='canvas');
      setSelected(result);setIndex(0);imageViewer.current?.fit();
      setViewPending(false);setViewSource(false);
    }
    setHistory(h=>mergeHistory(h,[result]));
    api('/api/anlas').then(setAnlas).catch(()=>{});
  }
  const toggleSettings = () =>
    setSettingsHidden((value) => {
      try {
        localStorage.setItem("novelai-settings-hidden", String(!value));
      } catch {}
      return !value;
    });
  const startResultImageDrag=useCallback((event,entry,imageIndex,fromHistory=false)=>{
    const image=entry?.images?.[imageIndex];
    if(!image?.url||image.deletedAt)return;
    // Only the opaque token travels with the native drag. Resolve the visible
    // record again at drop time, including its original (unfiltered) index.
    const token=crypto.randomUUID();
    internalImageDrag.current={token,id:entry.id,imageIndex,url:image.url,fromHistory};
    event.dataTransfer.setData(IMAGE_DRAG_TYPE,token);event.dataTransfer.effectAllowed='copy';
  },[]);
  const endResultImageDrag=useCallback(()=>{internalImageDrag.current=null;dragDepth.current=0;setDraggingImage(false);},[]);
  function isImageDrop(transfer){
    const types=Array.from(transfer.types);
    return types.includes('Files')||!!internalImageDrag.current&&(types.includes(IMAGE_DRAG_TYPE)||types.includes('text/uri-list'));
  }
  function matchesResultDrag(transfer,source){
    if(!source)return false;
    const token=transfer.getData(IMAGE_DRAG_TYPE);
    if(token)return token===source.token;
    // Some browsers discard custom types. Only accept the exact URL of an
    // active local drag, never an arbitrary pasted link or external filename.
    return source.url.startsWith('/api/results/')&&
      transfer.getData('text/uri-list').trim()===new URL(source.url,location.href).href;
  }
  const seedRead=useRef(0);
  const inspector=useImageInspector();
  const {candidate:importCandidate,inspectImage,revision:imageImportRequest,close:closeImageImport}=inspector;
  function openInspector(){
    if(inspector.items.length)inspector.reopen();
    else imageImportRef.current.click();
  }
  function importImageParameters(options) {
    try {
      const next = applyMetadata(state, importCandidate.metadata, options);
      if(next.prompt!==state.prompt)next.promptCards=[];if(next.negative!==state.negative)next.negativeCards=[];
      replaceWorkbench(next,'已导入所选图片参数，尚未提交生成。');
      setPage("studio");
      setTab("prompt");
      setMobile("prompt");
      setError("");
      closeImageImport();
    } catch (error) {
      setError(error.message);
    }
  }
  function preciseReferenceTarget(){
    const target=latestEditor.current;
    const {model,mode,precise}=target.state;
    if(!supportsPreciseReference(model,mode))throw Error('当前生成模式不支持精准参考。');
    if((precise?.length||0)>=MAX_PRECISE_REFERENCES)throw Error('精准参考已满，请先移除一张。');
    return target;
  }
  async function appendImportedReference(picture,target,danbooruPost,inspectionRevision){
    const model=target.state.model;
    const reference=await createPreciseReference(picture.dataURL,{name:picture.name,v5:!isV45(model)});
    // Switching, removing or closing a picture invalidates its pending decode.
    if(inspectionRevision!==undefined&&inspectionRevision!==imageImportRequest.current)return;
    if(danbooruPost)reference.danbooruPost=danbooruPost;
    const latest=preciseReferenceTarget();
    if(latest.variant!==target.variant)throw Error('编辑目标已切换，请在当前方案重新导入。');
    latest.apply(state=>({
      ...(state.referenceMode==='precise'?state:changeReferenceMode(state,'precise')),
      precise:[...(state.precise||[]),reference],
    }));
    setPage('studio');
    setInspectorTab('settings');
    if(settingsHidden)toggleSettings();
    setMobile('settings');
    setNotice('已添加精准参考，生成尺寸保持不变。');
  }
  async function useImportedReference(candidate){
    const request=imageImportRequest.current;
    await appendImportedReference({dataURL:candidate.dataURL,name:candidate.file?.name},preciseReferenceTarget(),undefined,request);
    if(imageImportRequest.current===request)closeImageImport();
  }
  async function useDanbooruReference(post){
    const target=preciseReferenceTarget();
    const response=await fetch(danbooruImageUrl(post.original));
    if(!response.ok)throw Error('读取 D 站原图失败，请稍后再试。');
    const blob=await response.blob();
    const picture=await readImageFile(new File([blob],`Danbooru #${post.id}`,{type:blob.type}));
    await appendImportedReference(picture,target,post);
  }
  async function useAtlasReference(file){
    const target=preciseReferenceTarget();
    const picture=await readImageFile(file);
    await appendImportedReference(picture,target);
  }
  function useImportedImage(candidate = importCandidate) {
    if (!candidate?.dataURL) return;
    setState((s) => ({
      ...s,
      mode: "img2img",
      source: candidate.dataURL,
      mask: "",
      width: Math.max(
        64,
        Math.min(4096, Math.round(candidate.width / 64) * 64),
      ),
      height: Math.max(
        64,
        Math.min(4096, Math.round(candidate.height / 64) * 64),
      ),
    }));
    setPage("studio");
    comparison.disarm();
    setMobile("canvas");
    closeImageImport();
  }
  async function saveResult(entry=selected,imageIndex=index,toOutput=false) {
    if (!entry?.id || savingImage) return;
    setSavingImage(true);
    try {
      const response = await fetch(toOutput?"/api/recover-output":"/api/save-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, index:imageIndex }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error?.message || "保存失败");
      if(!result.image||(result.id!=null&&result.id!==entry.id)||(result.index!=null&&result.index!==imageIndex))throw Error('保存回执与所选图片不符，请刷新历史核对。');
      const patch=current=>current?.id!==entry.id?current:{
        ...current,images:current.images.map((image,i)=>i===imageIndex?result.image:image),
        ...(toOutput?{warnings:result.warnings||[]}:{})
      };
      setSelected(patch);
      setHistory(entries=>entries.map(patch));
      if(picks.activeId)void picks.refresh();
      setNotice(toOutput?'已补存到输出目录，未重新生成。':
        (result.alreadySaved?'图片已保存在':'已保存到')+'：'+result.image.savedPath);
      setError(result.warnings?.join("；") || "");
      return result;
    } catch (error) {
      setError(error.message);
      return {error:error.message};
    } finally {
      setSavingImage(false);
    }
  }
  const spec =
    schema.models.find((m) => m.id === state.model) || schema.models[0];
  const { preview, previewError } = useMemo(() => {
    try {
      return { preview: buildRequest(editState), previewError: "" };
    } catch (e) {
      return { preview: undefined, previewError: e.message };
    }
  }, [editState]);
  async function refreshHistory(reset=false){
    if(picks.ready||picks.error)void picks.refresh();
    historyLoad.current?.abort();const controller=new AbortController();historyLoad.current=controller;setHistoryLoadingMore(false);setHistoryPhase('loading');setHistoryError('');
    try{const data=await startupJSON('/api/history',{signal:controller.signal,timeoutMs:8000});if(controller.signal.aborted)return;if(!Array.isArray(data.entries))throw Error('历史记录格式无效');setHistory(previous=>mergeHistory(reset===true?[]:previous,data.entries));setHistoryNextCursor(data.nextCursor||null);setHistoryPhase('ready');}
    catch(e){if(!controller.signal.aborted){setHistoryPhase('error');setHistoryError(e.message);}}
  }
  async function loadOlderHistory(){
    if(!historyNextCursor||historyLoadingMore||historyPhase==='loading')return;
    const cursor=historyNextCursor,controller=new AbortController();historyLoad.current=controller;setHistoryLoadingMore(true);setHistoryError('');
    try{const data=await startupJSON('/api/history?before='+encodeURIComponent(cursor),{signal:controller.signal,timeoutMs:8000});if(controller.signal.aborted)return;if(!Array.isArray(data.entries))throw Error('历史记录格式无效');setHistory(previous=>mergeHistory(previous,data.entries));setHistoryNextCursor(data.nextCursor||null);}
    catch(e){if(!controller.signal.aborted)setHistoryError(e.message);}
    finally{if(!controller.signal.aborted)setHistoryLoadingMore(false);}
  }
  useEffect(()=>{refreshHistory();return()=>historyLoad.current?.abort();},[]);
  useEffect(()=>{if(followResults.current)historyStripRef.current?.scrollTo({top:0});},[history[0]?.id,viewPending]);
  useEffect(()=>{if(wasServerBusy.current&&!connection.serverBusy)refreshHistory();wasServerBusy.current=connection.serverBusy;},[connection.serverBusy]);
  const lastSavedMode=useRef(state.mode);
  useEffect(() => {
    let dirty=true;
    const save=()=>{
      if(!dirty)return;
      try{
        localStorage.setItem('novelai-studio-v1',JSON.stringify(exportPreset(state)));
        dirty=false;
      }catch{
        setError('当前草稿未能自动保存。请检查扩展 JSON 和浏览器存储空间，关闭前先保存草稿。');
      }
    };
    if(lastSavedMode.current!==state.mode){lastSavedMode.current=state.mode;save();return;}
    const timer=setTimeout(save,450);
    window.addEventListener('pagehide',save);
    return()=>{clearTimeout(timer);window.removeEventListener('pagehide',save);};
  }, [state]);
  useEffect(() => {
    if (!busy) return;
    const start = pending?.startedAt ? Date.parse(pending.startedAt) : Date.now();
    setElapsed(Math.max(0,Math.round((Date.now()-start)/1000)));
    const t = setInterval(
      () => setElapsed(Math.round((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [busy,pending?.id]);
  const shortcutRef = useRef({});
  useEffect(() => {
    const handler = (e) => {
      const dialogOpen = !!document.querySelector('dialog[open]');
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && page === "studio" && !e.defaultPrevented && !e.isComposing && e.keyCode!==229 && !dialogOpen) {
        e.preventDefault();
        generationRef.current?.();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s" && page === "studio" && !e.defaultPrevented && !e.isComposing && !dialogOpen) {
        if (shortcutRef.current.board) {
          e.preventDefault();
          setNotice('请点击要保存的对照图片下方的「保存」。');
        } else if (shortcutRef.current.canSave) {
          e.preventDefault();
          shortcutRef.current.save?.();
        }else{e.preventDefault();setNotice('请先查看一张可保存的结果图，或等待当前保存结束。');}
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight") && page === "studio" && !e.defaultPrevented && !e.isComposing && !dialogOpen) {
        const target = e.target;
        if (target?.closest?.('input,textarea,select,[contenteditable=""],[contenteditable="true"]')) return;
        e.preventDefault();
        shortcutRef.current.stepHistory?.(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented && !e.isComposing && !dialogOpen) {
        const target = e.target;
        if (target?.closest?.('input,textarea,select,[contenteditable=""],[contenteditable="true"]')) return;
        e.preventDefault();
        setFeature({ type: "shortcuts" });
        return;
      }
      if (e.key === "Escape") setJsonOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [page]);
  useEffect(() => {
    if (jsonOpen) {
      dialogRef.current?.showModal();
    } else dialogRef.current?.close();
  }, [jsonOpen]);
  async function submit(payload, options = {}) {
    if (busyRef.current) {
      if(options.workshopKey)throw Error('当前有任务进行中。');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    followResults.current=true;setArrivals(null);
    const loadingSkin=resolveLoadingSkin(appearance.loadingSkin,lastLoadingSkin.current);
    lastLoadingSkin.current=loadingSkin;
    setPending({status:"running",loadingSkin,width:payload.novelai?.body?.parameters?.width||1024,height:payload.novelai?.body?.parameters?.height||1024});
    setViewPending(true);setShowComparison(false);setElapsed(0);
    setError("");
    setNotice("");
    setStreamEvents(0);
    setStreamImage("");
    if(status?.generationJobs&&!options.native&&['/ai/generate-image','/ai/generate-image-stream','/ai/upscale','/ai/augment-image'].includes(payload.novelai?.endpoint)){
      try{await remoteJob.start(payload,{workshopKey:options.workshopKey,loadingSkin,width:payload.novelai?.body?.parameters?.width||1024,height:payload.novelai?.body?.parameters?.height||1024},{...options,pickSessionId:picks.activeId,cacheOnly:privacy.cacheOnly});}catch(e){busyRef.current=false;setBusy(false);setError(e.message);if(selected?.images?.[index])setViewPending(false);setPending(p=>p?{...p,status:'failed',error:e.message}:null);if(options.workshopKey)throw e;}return;
    }
    try {
      const r = await fetch(
        options.native
          ? "/api/native"
          : `/api/request${payload.novelai?.endpoint?.endsWith("-stream") ? "?stream=1" : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            options.native
              ? {
                  route: options.route,
                  method:
                    options.route.endsWith("models") ||
                    options.route.endsWith("subscription")
                      ? "GET"
                      : "POST",
                  body: payload,
                }
              : { payload, ...(options.preventDuplicate?{preventDuplicate:true}:{}) },
          ),
        },
      );
      let d;
      if (r.headers.get("content-type")?.includes("ndjson")) {
        const reader = r.body.getReader(),
          decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          buffer += decoder.decode(value || new Uint8Array(), {
            stream: !done,
          });
          const lines = buffer.split("\n");
          buffer = lines.pop();
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line);
            if (event.type === "error")
              throw Error(
                event.error?.message || event.message || "原生流返回错误",
              );
            if (event.type === "result")
              d = event.result || event.data || event;
            else if (event.type === "event") {
              setStreamEvents((v) => v + 1);
              const e = event.data || event.event;
              if (e?.image && typeof e.image === "string")
                setStreamImage(`data:image/jpeg;base64,${e.image}`);
            }
          }
          if (done) break;
        }
        if (!d)
          throw Error(
            "流连接结束，未收到完成记录；请先核对历史记录，避免重复扣费。",
          );
      } else {
        d = await r.json();
        if (!r.ok)
          throw Error(
            `${d.error?.message || "请求失败"}${d.error?.requestId ? ` · 请求 ${d.error.requestId}` : ""}${d.error?.billingUnknown ? " · 上游计费状态未知，请勿盲目重试。" : ""}`,
          );
      }
      acceptResult(d);
      setPending(null);
    } catch (e) {
      setError(e.message);
      if(selected?.images?.[index])setViewPending(false);
      setPending(job=>job?{...job,status:"failed",error:e.message}:null);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function generate() {
    if (busyRef.current || comparison.busy) return;
    if(connection.blocked){setError(connection.blocked);return;}
    setEditingPositions(false);
    if(comparison.config.enabled)return comparison.run();
    try {
      const recovered = recoverParameterState(state);
      if (recovered.changed) setState(recovered.state);
      const current = recovered.state;
      const payload = buildRequest(current, { resolveSeed: true });
      validateRequest(current, payload);
      const p = payload.novelai.body.parameters;
      if (state.mode !== "generate" && p.image) {
        p.image = (
          await resizeSource(
            p.image.startsWith("data:")
              ? p.image
              : `data:image/png;base64,${p.image}`,
            p.width,
            p.height,
          )
        ).dataURL.split(",")[1];
        if (state.mode === "infill" && p.mask) {
          p.mask = (
            await resizeSource(
              p.mask.startsWith("data:")
                ? p.mask
                : `data:image/png;base64,${p.mask}`,
              p.width,
              p.height,
            )
          ).dataURL.split(",")[1];
        }
      }
      validateRequest(current, payload);
      const splitBatch=opusBatch&&p.n_samples>1;
      if(splitBatch){
        if(!status?.opusBatch)throw Error('当前服务尚未支持逐张模式，请更新本地服务后再试。');
        if(anlas?.pricingPolicy==='paid')throw Error('当前计数规则是付费 / 额度用尽，不能提交 Opus 逐张模式。');
        planOpusBatch(payload);
      }
      await submit(payload,{blendInpaint:state.mode==='infill'&&status?.blendInpaint,opusBatch:splitBatch,preventDuplicate:true,reconnectBeforeSend:true,
        retryBeforeSend:!androidLayout&&status?.retryBeforeSend&&retryUnsent});
    } catch (e) {
      setError(e.message);
    }
  }
  generationRef.current = generate;
  async function restore(entry,imageIndex=index,wholeBatch=false) {
    try {
      const editor=latestEditor.current;
      const next=await readResultRecipe(entry,imageIndex,{wholeBatch});
      if (latestEditor.current.state!==editor.state||latestEditor.current.variant!==editor.variant)
        throw Error('读取期间已切换或编辑配方，请重新选择要复用的图片。');
      const note=wholeBatch?'已恢复整批请求及起始 Seed。':
        next.seed<0?'已复用这张图的参数。独立 Seed 未知，已设为随机。':'已恢复请求参数及实际随机种子。';
      replaceWorkbench(next,note);
    } catch (e) { setError(e.message); }
  }
  async function useImage(kind, entry = selected, imageIndex = index) {
    try {
      if (!entry?.images?.[imageIndex]) return;
      const blob=await resultBlob(entry.images[imageIndex].url);
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (kind === "tools") {
        setToolImage(data);
        setPage("tools");
      } else {
        setState((s) => ({
          ...s,
          source: data,
          mode: kind === "infill" ? "infill" : "img2img",
          strength: kind === "enhance" ? 0.2 : s.strength,
          mask: "",
          nativeModel: spec.inpaintingModel,
        }));
        setPage("studio");
      }
      return data;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }
  // 工坊以独立的单张配方运行，沿用主画布的任务互斥、回执、历史与计费。
  async function runWorkshop(payload){
    if(testBlocked||busyRef.current||!status?.blendInpaint)throw Error(testBlocked||'请等待本地重绘服务就绪。');
    const options={workshopKey:photoEditor.key,blendInpaint:true,preventDuplicate:true,
      reconnectBeforeSend:true,retryBeforeSend:!androidLayout&&status.retryBeforeSend&&retryUnsent};
    updateWorkshopJob(options,{status:'submitting'});
    try { await submit(payload,options); }
    catch(error){updateWorkshopJob(options,null);throw error;}
  }
  function openPhotoEditor({image,mode='adjust',mask='',target=null,origin=null}){
    setPhotoEditor({key:crypto.randomUUID(),image,mode,mask,target,origin});
  }
  function photoEditorFromImage(image,mode='adjust',origin=null){
    if(!image?.url)return;
    openPhotoEditor({image:{url:image.url,name:image.savedName||image.outputName||image.name||'',width:image.width,height:image.height},mode,origin});
  }
  function startInpaint(entry=selected,imageIndex=index){
    photoEditorFromImage(entry?.images?.[imageIndex],'inpaint',{entry,index:imageIndex});
  }
  function editInpaintMask(){
    if(!state.source)return;
    openPhotoEditor({image:{dataUrl:state.source,name:'inpaint-source.png'},mode:'inpaint',mask:state.mask,target:{width:state.width,height:state.height}});
  }
  // 修图工坊回传：底图/蒙版/尺寸写入主状态；提示词与强度/噪声只在有变化时写回当前编辑方案（卡片区间按原规则重排）。
  function acceptEditedSource(kind,{imageDataUrl,maskDataUrl='',width,height,prompt,negative,strength,noise},{enhance=false}={}){
    // One composed write: comparison.setEffective derives from the current snapshot, so separate calls would overwrite each other.
    const changed=[];
    if(typeof prompt==='string'&&prompt!==editState.prompt)changed.push('正面提示词');
    if(typeof negative==='string'&&negative!==editState.negative)changed.push('负面提示词');
    if(Number.isFinite(strength)&&strength!==Number(editState.strength))changed.push(`强度 ${strength.toFixed(2)}`);
    if(Number.isFinite(noise)&&noise!==Number(editState.noise))changed.push(`噪声 ${noise.toFixed(2)}`);
    comparison.setEffective(s=>{
      let next={...s,source:imageDataUrl,mode:kind,mask:kind==='infill'?maskDataUrl:'',width,height,nativeModel:spec.inpaintingModel};
      for(const [key,value] of [['prompt',prompt],['negative',negative]]){
        if(typeof value!=='string'||value===s[key])continue;
        const target=readPromptTarget(next,key);
        next=target?writePromptTarget(next,key,value,rebaseCards(target.text,value,validCards(target.cards,target.text))):{...next,[key]:value};
      }
      if(Number.isFinite(strength))next.strength=strength;
      if(Number.isFinite(noise))next.noise=noise;
      return next;
    });
    setPhotoEditor(null);setFeature(null);setPage('studio');setViewPending(false);setShowComparison(false);followResults.current=false;setViewSource(true);
    if(narrowWorkbench)setMobile('canvas');
    const extra=changed.length?`，并更新了${changed.join('、')}`:'';
    setNotice(kind==='infill'?`已把修图底图和蒙版送回局部重绘（${width} × ${height}）${extra}，尚未提交生成。`:enhance?`已按画质增强方案设为图生图（${width} × ${height}）${extra}，尚未提交生成。`:`已把修图结果设为图生图底图（${width} × ${height}），尚未提交生成。`);
  }
  async function sendEditedReference({imageDataUrl,name}){
    await appendImportedReference({dataURL:imageDataUrl,name},preciseReferenceTarget());
    setPhotoEditor(null);setFeature(null);
  }
  // History quick actions only prepare local editor inputs or the clipboard; none of them submits generation.
  async function historyQuickAction(entry, action, imageIndex=0) {
    const image = entry.images?.[imageIndex];
    if(!image||image.deletedAt||picksPending||picks.privateKeys.has(entry.id+':'+imageIndex))return;
    try {
      if(action==='restore'){
        if(!resultRequestUrl(entry,imageIndex))return inspectImage(null,entry,imageIndex);
        return restore(entry,imageIndex);
      }
      if (action === 'img2img') {
        if (!image) return;
        if (!(await useImage('img2img', entry, imageIndex))) return;
        if (narrowWorkbench) setMobile('canvas');
        setNotice('已设为图生图底图，尚未提交生成。');
      } else if (action === 'precise') {
        if (!image) return;
        const target = preciseReferenceTarget();
        const blob=await resultBlob(image.url);
        const picture = await readImageFile(new File([blob], image.name || 'history.png', {type: blob.type || 'image/png'}));
        await appendImportedReference(picture, target);
      } else if (action === 'edit') {
        photoEditorFromImage(image,'adjust',{entry,index:imageIndex});
      } else if (action === 'seed'||action === 'useSeed') {
        const request=++seedRead.current;
        const target=latestEditor.current;
        const seed=await readResultSeed(entry,imageIndex);
        if(request!==seedRead.current)return;
        if(action==='seed'){
          await navigator.clipboard.writeText(String(seed));
          setNotice(`已复制 Seed ${seed}。`);
        }else{
          const editor=latestEditor.current;
          if(editor.variant!==target.variant||editor.state.seed!==target.state.seed)
            throw Error('种子或方案已改变，请重新选择历史图。');
          editor.apply(applyResultSeed(editor.state,seed));
          setError('');
          setNotice(`已填入 Seed ${seed}，其他参数保持不变。`);
        }
      }
    } catch (e) {
      setError(e.name === 'NotAllowedError' ? '浏览器拒绝了剪贴板写入，Seed 未复制。' : e.message);
    }
  }
  function chooseModel(model) {
    setState((s) => ({
      ...s,
      model,
      negative:
        schema.models.find((m) => m.id === model)?.negativePrompt || s.negative,
      noise_schedule:
        schema.models.find((m) => m.id === model)?.defaultParameters
          .noise_schedule || "native",
      nativeModel:
        schema.models.find((m) => m.id === model)?.inpaintingModel || "",
    }));
  }
  function rememberSelection(event){
    const el=event.target;if(el.tagName!=='TEXTAREA')return;
    const field=el.dataset.promptField;if(!field)return;
    promptSelection.current={id:el.id,field,label:el.getAttribute('aria-label'),start:el.selectionStart,end:el.selectionEnd};
    const next={field,start:el.selectionStart,end:el.selectionEnd,text:el.value.slice(el.selectionStart,el.selectionEnd),value:el.value,variant:latestEditor.current.variant};
    setCardSelection(old=>old?.start===next.start&&old?.end===next.end&&old?.value===next.value&&old?.field===next.field&&old?.variant===next.variant?old:next);
  }
  function applyCardChange(field,edit){
    if(readPromptTarget(editState,field)?.text!==edit.before)return setError('文字已变化，请重新选择要更新的卡片。');
    if(edit.text!==edit.before)return editPromptText(field,edit);
    applyStateWithUndo(writePromptTarget(editState,field,edit.text,edit.cards));
    setNotice('已更新本次卡片关联，提示词未改变。');
  }
  function editPromptText(field,edit){
    const el=document.getElementById(promptElementId(field));
    cardTransaction.current={field,text:edit.text,cards:edit.cards};
    if(el){el.focus({preventScroll:true});el.setSelectionRange(edit.start,edit.end);document.execCommand('insertText',false,edit.inserted);}
    if(cardTransaction.current)update(field,edit.text);
  }
  function preparePromptReplacement(field,edit){
    const target=readPromptTarget(latestEditor.current.state,field);
    if(!target||target.text!==edit.before)return;
    const text=edit.before.slice(0,edit.start)+edit.inserted+edit.before.slice(edit.end);
    if(text!==edit.before)cardTransaction.current={field,text,cards:replaceRangeCards(edit.before,text,target.cards,edit.start,edit.end)};
  }
  async function saveSelectedCard(){
    const selection=cardSelection;if(!selection?.text?.trim()||savingCard)return;
    setSavingCard(true);try{
      const entry=await api('/api/library',{method:'POST',body:{kind:isNegativeTarget(selection.field)?'negative':'snippet',title:selection.text.trim().split('\n')[0].slice(0,24),category:'其他',text:selection.text,notes:'',cover:'',sourceUrl:'',payload:null}});
      const latest=latestEditor.current;
      const target=readPromptTarget(latest.state,selection.field);
      if(latest.variant===selection.variant&&target?.text===selection.value){
        const card=cardSnapshot(entry,selection.start,selection.end,selection.text,selection.field);
        comparison.setEffective(old=>writePromptTarget(old,selection.field,target.text,[...target.cards,card]));
      }
      recordCardUse(entry.id);setLibraryRevision(v=>v+1);setFeature({type:'library',seed:entry});setNotice('已保存选区；现在可以命名并设置封面。');
    }catch(e){setError(e.message);}finally{setSavingCard(false);}
  }
  async function editUsedCard(card){try{if(!card.presetId)throw Error('此片段还未保存到卡片库，请选中对应文字后保存。');const entry=await api('/api/library/'+card.presetId);setFeature({type:'library',seed:entry});}catch(e){setError(e.message);}}
  function pickQuickCard(entry,field){const el=document.getElementById(promptElementId(field));if(!el)return;promptSelection.current={id:el.id,field,label:el.getAttribute('aria-label'),start:el.selectionStart,end:el.selectionEnd};applyLibrary(entry,'quick');}
  function syncCardLabels(entry){
    setLibraryRevision(v=>v+1);
    const rename=cards=>cards.map(c=>c.presetId===entry.id?{...c,title:entry.title,category:entry.category||'其他'}:c);
    const sync=value=>({...value,...Object.fromEntries(['promptCards','negativeCards'].filter(k=>Array.isArray(value[k])).map(k=>[k,rename(value[k])])),...(Array.isArray(value.characters)?{characters:value.characters.map(sync)}:{})});
    setState(sync);comparison.setConfig(c=>({...c,overrides:{B:sync(c.overrides.B),C:sync(c.overrides.C)}}));
    for(const history of cardHistory.current.values())for(const [text,cards] of history)history.set(text,rename(cards));
  }
  function removeUsedCard(field,id,{quiet=false}={}){
    const current=readPromptTarget(latestEditor.current.state,field);if(!current)return;const edit=removeCard(current.text,current.cards,id);
    if(edit.detached){comparison.setEffective(old=>writePromptTarget(old,field,current.text,edit.cards));setNotice('已解除卡片关联；跨范围修改过的提示词保留。');}
    else{editPromptText(field,edit);if(!quiet)setNotice('已移除卡片及对应文字；Ctrl+Z 可撤销。');}
  }

  function applyStateWithUndo(next,target=comparison.variant){
    const before=structuredClone(variantState(state,comparison.config,target));
    if(target==='A'||!comparison.config.enabled)setState(next);
    else comparison.setConfig(c=>({...c,overrides:{...c.overrides,[target]:Object.fromEntries(COMPARISON_FIELDS.filter(k=>JSON.stringify(next[k])!==JSON.stringify(state[k])).map(k=>[k,next[k]]))}}));
    setUndoApply({before,after:structuredClone(next),target});
  }
  const comparisonBusy=comparison.busy||Boolean(status?.activeComparison);
  // Whole-recipe changes always include the comparison state in the undo snapshot.
  function replaceWorkbench(next,message,afterConfig=disarmedComparisonConfig(comparison.config)){
    if(comparisonBusy)throw Error('对照任务尚未结束，请稍后再切换配方。');
    setUndoApply({before:state,after:next,target:'A',
      comparison:{variant:comparison.variant,config:comparison.config},afterConfig});
    setState(next);
    comparison.setConfig(afterConfig);comparison.setVariant('A');
    setFeature(null);setPage('studio');setTab('prompt');setMobile('prompt');
    setEditingPositions(false);setShowComparison(false);
    setError('');setNotice(message);
  }
  function removeCharacter(id){
    const removed=editState.characters.find(c=>c.id===id);
    if(!removed)return;
    applyStateWithUndo({...editState,characters:editState.characters.filter(c=>c.id!==id)});
    if(positionCharacter===id)setEditingPositions(false);
    setError('');setNotice(removed.name?`已移除角色「${removed.name}」。`:'已移除角色。');
  }
  function applyDraw(text){
    const edit=styleEdit(editState,text);
    setFeature(null);setPage('studio');setTab('prompt');setMobile('prompt');
    requestAnimationFrame(()=>{
      document.getElementById('positive-tab')?.click();
      requestAnimationFrame(()=>{
        if(latestEditor.current.state.prompt!==editState.prompt||latestEditor.current.variant!==comparison.variant){
          setError('提示词或对照方案已变化，请重新选择配方。');return;
        }
        editPromptText('prompt',edit);
        setNotice('已应用画风，可用 Ctrl+Z 撤销。');
      });
    });
  }
  function prepareDrawComparison(texts){
    if(comparisonBusy||busy)throw Error('请等当前任务完成后再设置对照。');
    const next=styleComparison(editState,comparison.config,texts);
    setUndoApply({before:state,after:next.state,target:'A',
      comparison:{variant:comparison.variant,config:comparison.config},afterConfig:next.config});
    setState(next.state);
    comparison.setConfig(next.config);comparison.setVariant('A');
    setFeature(null);setShowComparison(false);setPage('studio');setTab('prompt');setMobile('prompt');
    setNotice('已排好 '+next.config.mode+' 同种子对照。检查参数后点击生成，共 '+texts.length+' 张。');
  }
  const testBlocked=busy||comparisonBusy?'当前有任务进行中。':connection.blocked||(!status?.generationJobs?'请先连接支持生成任务的本地服务。':'');
  async function submitStyleTest(payload,styleTest){
    if(testBlocked||busyRef.current)throw Error(testBlocked||'当前有任务进行中。');
    // Keep the shared generation lock and recovery ID. The drawer owns the
    // progress and result, so leave the main canvas and draft untouched.
    busyRef.current=true;testInFlight.current=true;setBusy(true);
    try{
      const id=await remoteJob.start(payload,{styleTest},{pickSessionId:picks.activeId,cacheOnly:privacy.cacheOnly,preventDuplicate:true,reconnectBeforeSend:true});
      setTestRecords(old=>old.some(t=>t.id===id)?old:recordStyleTest(old,styleTest,{id,status:'queued'}));
    }catch(error){
      testInFlight.current=false;busyRef.current=false;setBusy(false);
      throw error;
    }
  }
  function resetParameters(){
    if(comparisonBusy)return;
    const before=structuredClone(state);
    const beforeComparison={config:structuredClone(comparison.config),variant:comparison.variant};
    const next=resetParametersState(state);
    setState(next);
    comparison.disarm();
    setUndoApply({before,after:structuredClone(next),target:'A',comparison:beforeComparison});
    setError('');
    setTab('prompt');
    try{localStorage.setItem("novelai-studio-v1",JSON.stringify(exportPreset(next)));}catch{}
    setNotice('已重置全部界面参数为当前模型默认值；已生成图片与历史记录保留。');
  }
  function undoApplication(){
    const snapshot=undoApply;
    if(!snapshot)return;
    if(snapshot.comparison && comparisonBusy){
      setError('对照任务执行中，暂不可撤销这次操作。');
      return;
    }
    const current=variantState(state,comparison.config,snapshot.target);
    const comparisonChanged=snapshot.comparison && (
      comparison.variant!=='A' ||
      JSON.stringify(comparison.config)!==JSON.stringify(snapshot.afterConfig??disarmedComparisonConfig(snapshot.comparison.config))
    );
    if(comparisonChanged || JSON.stringify(current)!==JSON.stringify(snapshot.after)){
      setError('应用后已有新的编辑；为保留它们，未直接覆盖。可使用草稿或预设重新加载。');
      return;
    }
    if(snapshot.comparison){
      setState(snapshot.before);
      comparison.setConfig(snapshot.comparison.config);
      comparison.setVariant(snapshot.comparison.variant);
      try{localStorage.setItem("novelai-studio-v1",JSON.stringify(exportPreset(snapshot.before)));}catch{}
    }else{
      applyStateWithUndo(snapshot.before,snapshot.target);
    }
    setUndoApply(null);
    setNotice('已撤销应用。');
  }
  function applyLibrary(entry,mode){
    try{
      if(entry.kind==='draft'){
        if(!entry.payload?.state)throw Error('草稿没有完整编辑状态。');
        const next=recoverParameterState({...defaults(entry.payload.state.model),...entry.payload.state}).state;
        replaceWorkbench(next,'已恢复草稿；对照开关保持关闭。',comparisonDefaults(entry.payload.comparison));return;
      }
      if(entry.kind==='preset'){
        if(!entry.payload?.state)throw Error('完整预设缺少参数快照。');
        const clean=exportPreset(entry.payload.state).state;
        const next=recoverParameterState({...defaults(clean.model),...clean,source:editState.source,mask:editState.mask}).state;
        replaceWorkbench(next,'已应用完整预设：提示词、角色和全部参数；对照已关闭，未自动生图。');return;
      }
      if(entry.kind==='parameters'){
        const source=entry.payload?.state;if(!source)throw Error('此预设没有参数快照。');
        const next={...editState};for(const key of ['width','height','steps','scale','n','seed','sampler','noise_schedule','cfg_rescale','strength','noise'])if(Object.hasOwn(source,key))next[key]=source[key];
        const excluded=new Set(['v4_prompt','v4_negative_prompt','prompt','negative_prompt','image','mask','seed']);
        next.overrides={...editState.overrides,...Object.fromEntries(Object.entries(source.overrides||{}).filter(([key])=>!excluded.has(key)))};
        applyStateWithUndo(recoverParameterState(next).state);setFeature(null);setNotice('已应用参数预设，提示词和图片保留。');return;
      }
      if(entry.kind==='character'&&entry.payload?.characters?.length){
        const chars=entry.payload.characters.map(cloneCharacterWithCards);if(editState.characters.length+chars.length>32)throw Error('角色超过 32 个上限。');
        applyStateWithUndo({...editState,characters:[...editState.characters,...chars]});setTab('characters');setFeature(null);setNotice('已添加角色预设。');return;
      }
      const selection={field:'prompt',...promptSelection.current};if(entry.kind==='negative'&&!isNegativeTarget(selection.field)){selection.field=selection.field.startsWith('character:')?selection.field.replace(/:prompt$/,':negative'):'negative';selection.id=promptElementId(selection.field);selection.start=selection.end=readPromptTarget(editState,selection.field)?.text.length||0;}
      const text=String(entry.text||'');if(!text)throw Error('预设没有提示词内容。');recordCardUse(entry.id);
      setFeature(null);setPage('studio');setTab(selection.id==='positive'||selection.id==='negative'?'prompt':'characters');
      requestAnimationFrame(()=>{
        if(selection.id==='negative')document.getElementById('negative-tab')?.click();else if(selection.id==='positive')document.getElementById('positive-tab')?.click();
        requestAnimationFrame(()=>{
          const el=selection.id?document.getElementById(selection.id):[...document.querySelectorAll('textarea')].find(x=>x.getAttribute('aria-label')===selection.label);
          if(!el){setError('目标提示词框已关闭或角色已删除，请重新选择。');return;}
          const start=Math.min(mode==='replace'?selection.start:selection.end,el.value.length),end=mode==='replace'?Math.min(selection.end,el.value.length):start;
          const field=selection.field, target=readPromptTarget(latestEditor.current.state,field);
          if(!target)return;
          const edit=insertCard(el.value,start,end,entry,target.cards,field);applyCardChange(field,{...edit,before:el.value});
          if(mode!=='quick')setNotice('已添加提示词卡片；Ctrl+Z 可撤销。');
        });
      });
    }catch(e){setError(e.message);}
  }
  async function resultAction(kind){
    try{
      if(kind==='B'&&comparisonBusy)throw Error('对照任务尚未结束，请稍后设置 B。');
      const snapshot=await readResultRecipe(selected,index);
      if(kind==='B'){
        comparison.createB(snapshot);
        setShowComparison(false);
        setInspectorTab('settings');
        if(settingsHidden)toggleSettings();
        if(narrowWorkbench)setMobile('settings');
        setNotice('已从结果创建 B，尚未提交生成。');
      }
      else setFeature({type:'library',seed:{kind:'preset',title:'',category:'其他',notes:`来源请求 ${selected.requestId||selected.id}`,text:snapshot.prompt,sourceUrl:'',cover:'',payload:{state:exportPreset(snapshot).state}}});
    }catch(e){setError(e.message);}
  }
  const picksPending=!picks.ready&&(!status||!!status.picks);
  const visibleHistory=useMemo(()=>{
    if(picksPending)return [];
    if(picks.roundOnly)return picks.history;
    if(!picks.privateKeys.size)return history;
    return history.flatMap(entry=>{
      if(!entry.images?.length)return [entry];
      const images=entry.images.map((im,i)=>picks.privateKeys.has(entry.id+':'+i)?null:im);
      return images.some(im=>im&&!im.deletedAt)?[{...entry,images}]:[];
    });
  },[history,picksPending,picks.history,picks.roundOnly,picks.privateKeys]);
  const fullEntry=h=>history.find(item=>item.id===h.id)||picks.entryFor(h.id)||h;
  const selectionHidden=selected&&(picksPending||picks.privateKeys.has(selected.id+':'+index));
  const hiddenSibling=selected?.images?.some((_,i)=>picks.privateKeys.has(selected.id+':'+i));
  const activeImage = selectionHidden||viewPending||selected?.images?.[index]?.deletedAt ? null : selected?.images?.[index];
  const shareBlocked=picksPending||picks.allPrivateKeys.has(selected?.id+':'+index);
  const boardVisible=Boolean(comparison.record&&showComparison&&!editingPositions);
  const resultVisible=!boardVisible&&!editingPositions&&!viewPending&&!(state.mode!=='generate'&&viewSource);
  shortcutRef.current = {
    board:boardVisible,
    canSave: Boolean(activeImage && resultVisible && !savingImage),
    save: () => saveResult(),
    stepHistory: (delta) => {
      if (!visibleHistory.length) return;
      const visible=!androidLayout&&inspectorTab==='history'&&!settingsHidden&&historyStripRef.current;
      if(visible){
        const cells=[...visible.querySelectorAll('[data-history-id]')];
        const cur=cells.findIndex(cell=>cell.getAttribute('aria-pressed')==='true');
        const cell=cells[cur<0?0:cur+delta];
        if(cell){cell.click();cell.scrollIntoView({block:'nearest'});}
        return;
      }
      const cur = selected ? visibleHistory.findIndex(h=>h.id===selected.id) : -1;
      const target=visibleHistory[cur<0?0:cur+delta];
      if(!target)return;
      followResults.current = false;
      setViewPending(false);
      setShowComparison(false);
      setViewSource(false);
      setEditingPositions(false);
      setSelected(fullEntry(target));
      setIndex(Math.max(0, target.images?.findIndex((image) => image&&!image.deletedAt) || 0));
      imageViewer.current?.fit();
    },
  };
  // Split compare only for results produced by an image mode, against the source currently in the editor.
  const sourceCompareAvailable = Boolean(activeImage&&state.mode!=="generate"&&state.source&&['img2img','infill'].includes(selected?.action));
  const estimate=useMemo(()=>generationEstimate(state,preview,comparison.config,opusBatch,anlas),
    [state,preview,comparison.config,opusBatch,anlas]);
  const {totalQuote,batchReason}=estimate;
  const params=preview?.novelai?.body?.parameters;
  const wait=busy?generationWait(pending,elapsed,remoteJob.connectionError):null;
  const gatewayLabel=wait?.label||connection.label;
  const dockWarning=connection.blocked||connection.remoteGateway?.message||
    (connection.modelPhase==='error'?'网关连接尚未确认，点击生成只会提交一次':'');
  const historyActionsRef = useRef({});
  historyActionsRef.current = {
    refresh: () => refreshHistory(),
    older: () => loadOlderHistory(),
    search: () => setFeature({ type: 'generated-library' }),
    pending: (how) => {
      setEditingPositions(false);
      followResults.current = true;
      setViewPending(true);
      setShowComparison(false);
      imageViewer.current?.fit();
      if (narrowWorkbench && !how?.keyboard) setMobile('canvas');
    },
    select: (h, how) => {
      followResults.current = false;
      setViewPending(false);
      setShowComparison(false);
      setViewSource(false);
      setEditingPositions(false);
      setSelected(fullEntry(h));
      if(h.id===arrivals?.latest.id)setArrivals(null);
      setIndex(how?.imageIndex??Math.max(0, h.images?.findIndex(image=>image&&!image.deletedAt)??0));
      imageViewer.current?.fit();
      if (narrowWorkbench && !how?.keyboard) setMobile('canvas');
    },
    quick: (h,action,i)=>historyQuickAction(fullEntry(h),action,i),
  };
  const stableHistoryRefresh = useCallback(() => historyActionsRef.current.refresh(), []);
  const stableHistoryOlder = useCallback(() => historyActionsRef.current.older(), []);
  const stableHistorySearch = useCallback(() => historyActionsRef.current.search(), []);
  const stableHistoryPending = useCallback((how) => historyActionsRef.current.pending(how), []);
  const stableHistorySelect = useCallback((h, how) => historyActionsRef.current.select(h, how), []);
  const stableHistoryQuick = useCallback((h, action, i) => historyActionsRef.current.quick(h, action, i), []);
  const outputDirectory =
    status?.outputDirectory || "userdata/output";
  const saveDirectory =
    status?.saveDirectory || "userdata/saved";
  const savedToOutput = activeImage?.savedToLibrary === true;
  const generateLabel=busy ? `正在生成 · ${elapsed}s` : comparison.busy?'对照执行中…':connection.remoteGateway?.blocked?`等待 ${connection.remoteGateway.retryAfterSeconds} 秒后再试`:connection.serverBusy?'等待服务端任务结束':connection.blocked?'暂时无法生成':comparison.config.enabled?`生成 ${comparison.config.mode} · ${comparison.config.rounds*(comparison.config.mode==='AB'?2:3)} 张`:'生成图像';
  return (
    <div
      className={`app${viewerFocused?" viewer-focused":""}${isExstiaSkin(appearance.workbenchSkin)?" exstia-workbench":""}${basicMode?" share-basic":""}${appearance.workbenchSkin!=="classic"?" themed-workbench":""}${draggingImage ? " is-file-dragging" : ""}`}
      data-workbench-skin={appearance.workbenchSkin}
      data-gal={artworkTheme?.id}
      data-gal-alt={alternatePortrait||undefined}
      data-gal-minimal={artworkTheme&&!appearance.characterDecorations||undefined}
      data-platform={androidLayout?'android':'desktop'}
      data-character-ui={appearance.characterDecorations&&CHARACTER_UI_SKINS.includes(appearance.workbenchSkin)?'on':'off'}
      onSelectCapture={rememberSelection}
      onBlurCapture={rememberSelection}
      onDragEnterCapture={event=>{
        if(internalImageDrag.current?.fromHistory&&event.target.closest?.('.image-input')&&isImageDrop(event.dataTransfer)){
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onDragEnter={(event) => {
        if(event.target.closest?.('.image-input,[data-local-image-drop]')){dragDepth.current=0;setDraggingImage(false);return;}
        if (isImageDrop(event.dataTransfer)) {
          event.preventDefault();
          dragDepth.current++;
          setDraggingImage(true);
        }
      }}
      onDragOver={(event) => {
        if(event.target.closest?.('.image-input,[data-local-image-drop]')){setDraggingImage(false);return;}
        if (isImageDrop(event.dataTransfer)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDraggingImage(false);
      }}
      onDropCapture={(event) => {
        const source=internalImageDrag.current;
        const internal=matchesResultDrag(event.dataTransfer,source);
        const input=event.target.closest?.('.image-input');
        if((input&&!(internal&&source.fromHistory))||event.target.closest?.('[data-local-image-drop]')){
          dragDepth.current=0;setDraggingImage(false);return;
        }
        if (!isImageDrop(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        dragDepth.current = 0;
        setDraggingImage(false);
        if(internal){
          internalImageDrag.current=null;
          const entry=source.fromHistory?visibleHistory.find(item=>item.id===source.id):selected;
          const image=entry?.images?.[source.imageIndex];
          if(entry?.id!==source.id||image?.url!==source.url||image.deletedAt||picksPending||picks.privateKeys.has(source.id+':'+source.imageIndex)){
            setError('这张图片已不在可见历史中，请重新选择。');
            return;
          }
          void inspectImage(null,entry,source.imageIndex);
          return;
        }
        inspector.files(event.dataTransfer.files);
      }}
    >
      {draggingImage && (
        <div className="drop-screen">
          <ImagePlus size={44} />
          <strong>松开图片，读取创作参数</strong>
          <span>可一次拖入多张图片，在本机对比参数</span>
        </div>
      )}
      <header className="topbar studio-header">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage("studio");
          }}
        >
          {isPrecureSkin(appearance.workbenchSkin)?<ThemeBrandMark skin={appearance.workbenchSkin}/>:<Sparkles size={23} />}
          <span>
            Lucifer <em>NovelAI FX</em>
          </span>
        </a>
        {page!=='studio'&&<button className="back-studio" onClick={()=>setPage('studio')}><Palette size={16}/>创作</button>}
        <div className="feature-nav">
          <button className="draw-entry" onClick={()=>setFeature({type:'style-draw'})}><Dices size={16}/>画风抽卡</button>
          <button data-character-role="library" onClick={()=>setFeature({type:'library'})}>卡片 / 预设</button>
          <AssetMenu onFeature={type=>setFeature({type})}/>
        </div>
        <span className="anlas-toolbar">
          <button title={`累计预估消耗，重启保留；当前请求预计 ${totalQuote??'未知'} Anlas`} onClick={()=>setFeature({type:'anlas'})}>
            Anlas Σ {anlas?.sessionTotal??'—'}{anlas?.sessionUnknown?' + ?':''}
          </button>
        </span>
        <button
          className="image-import-button" aria-label="导入图片" title="导入图片"
          onClick={openInspector}
        >
          <ImagePlus size={16} /><span>导入图片{inspector.items.length>0?' · '+inspector.items.length:''}</span>
        </button>
        <button className="clipboard-import" aria-label="剪贴板读图" title="剪贴板读图 · 粘贴图片或链接，提取参数" onClick={()=>setFeature({type:'style-draw',clipboard:true})}>
          <ClipboardPaste size={16}/><span>剪贴板读图</span>
        </button>
        <input
          ref={imageImportRef}
          type="file"
          hidden
          multiple aria-label="上传图片读取参数"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          onChange={(event) => {
            inspector.files(event.target.files);
            event.target.value = "";
          }}
        />
        <ShieldButton/>
        <div className="connection" data-wait={wait?.slow?"slow":undefined} title={wait?.hint||wait?.line||connection.localError||connection.modelError||'模型列表可访问不代表生图队列实时正常。'}>
          <span className={gatewayLabel==='API 已配置' ? "dot connected" : "dot"} />
          <span aria-live="polite">{gatewayLabel}</span>
          <button type="button" className="connection-recheck" aria-label="重新检查连接" title="重新检查连接（不会提交生图）" onClick={connection.checkConnection}><RefreshCw size={13}/></button>
        </div>
        <SkinButton skin={appearance.workbenchSkin} onClick={()=>setFeature({type:'appearance'})}/>
        <TopbarMoreMenu onPrivacy={()=>setPrivacyOpen(true)}
          onFeature={type=>setFeature({type})}
          onTools={()=>setPage('tools')}
          onSettings={()=>setFeature({type:'settings'})}
          onTutorial={()=>setFeature({type:'settings',initialTab:'tutorial'})}
          onToggleBasic={switchBasic} basicMode={basicMode}
          onReleaseCenter={()=>setReleaseCenterOpen(true)}
          onReleaseNotes={()=>setReleaseOpen(true)}
          updateVersion={appUpdate.available?.latestVersion}
          page={page}
          comparisonBusy={comparisonBusy}
          onGlossary={()=>setFeature({type:'glossary',text:translationSource()})}
          onAgent={()=>setFeature({type:'agent'})}
          onShortcuts={()=>setFeature({type:'shortcuts'})}
          onResetLayout={panelLayout.reset}
          onResetParams={resetParameters}
          onExportPreset={async()=>{
            try {
              await downloadJSON(exportPreset(state), "NovelAI-配方.json");
            } catch (e) {
              setError(e.message);
            }
          }}
          onImportPreset={()=>importRef.current.click()}
        />
        <input
          ref={importRef}
          type="file"
          hidden
          accept="application/json,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              if (f.size > 15 * 1024 * 1024) throw Error("配方过大");
              const d = JSON.parse(await f.text());
              const next=d.format==='novelai-studio'&&d.version===1&&d.state
                ? recoverParameterState({...defaults(d.state.model),...d.state,
                    parameterPolicyVersion:d.state.parameterPolicyVersion||0}).state
                : stateFromPayload(d);
              replaceWorkbench(next,'配方已导入；对照开关保持关闭。');
            } catch (error) {
              setError(error.message);
            }
            e.target.value = "";
          }}
        />
      </header>
      {status?.recoverableResults?.filter(item=>item.id!==pending?.failure?.recoveryId&&
        !comparison.record?.jobs?.some(job=>job.error?.recoveryId===item.id)).map(item=>
        <div className="banner error" key={item.id}>
          <span>{new Date(item.createdAt).toLocaleTimeString()} · 已收到 {item.count} 张，尚未保存。临时数据最多保留 15 分钟，重启会丢失。</span>
          <button disabled={busy||comparisonBusy||recovering} onClick={()=>recoverImage({error:{recoveryId:item.id}})}>仅补存文件</button>
        </div>)}
      {(error || notice) && (
        <div
          className={`banner ${error ? "error" : "success"}`}
          role={error ? "alert" : "status"}
        >
          <span>{error || notice}</span>
          {undoApply&&!error&&<button onClick={undoApplication}>{notice.startsWith('已移除角色')?'撤销移除':'撤销应用'}</button>}
          <button
            aria-label="关闭提示"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div className="studio-page" hidden={page!=="studio"}>
          <ThemeWorkbenchBanner skin={appearance.workbenchSkin} narrow={narrowWorkbench}/>
          <div className="mobile-tabs">
            {[
              ["prompt", androidLayout?"创作 · 提示词与参数":"提示词"],
              ["canvas", "画布"],
              ...(!androidLayout?[["settings", inspectorTab==='history'?"历史":"参数"]]:[]),
            ].map(([v, n]) => (
              <button
                aria-label={n}
                title={v==='canvas'&&freshResult?'新图已到，点击查看':undefined}
                className={mobile===v?'selected':v==='canvas'&&freshResult?'fresh-result':''}
                aria-pressed={mobile === v}
                key={v}
                onClick={() => {setMobile(v);if(v==="settings"&&settingsHidden)toggleSettings();}}
              >
                {v==='canvas'&&freshResult?'查看新图':n}
              </button>
            ))}
          </div>
          <main
            data-prompt-layout={promptLayout.preferences.mode}
            ref={panelLayout.ref}
            className={`studio mobile-${mobile}${androidLayout?" android-combined":""}${settingsHidden&&!androidLayout ? " settings-hidden" : ""}`}
          >
            <div className="panel-resizer panel-resizer-left" {...panelLayout.separator('left')}/>
            <div className="panel-resizer panel-resizer-right" {...panelLayout.separator('right')}/>
            <aside className="left-panel">
              <div className="left-panel-content">
              {!narrowWorkbench&&<ThemePromptHeader skin={appearance.workbenchSkin}/>}
              <ModelChooser portrait={artworkTheme} alternate={alternatePortrait}
                onSwapPortrait={()=>updateAppearance(swapPortrait(appearance))}
                value={state.model} onChange={changeModel} effort={editState.effort} mode={state.mode}
                onEffort={effort=>update('effort',effort)}/>
              <div className="left-scroll">
                <PromptPanel
                  active={page==='studio'} layout={promptLayout.preferences} onToggleMain={promptLayout.toggleMain} onToggleCharacter={promptLayout.toggleCharacter} onToggleField={promptLayout.toggleField}
                  state={editState}
                  update={update}
                  setState={comparison.setEffective}
                  tab={tab}
                  setTab={setTab}
                  onError={setError}
                  onReplacePromptRange={preparePromptReplacement}
                  suggestionMode={suggestionMode} onPosition={positionCharacterOnCanvas} onRemoveCharacter={removeCharacter}
                  appearanceKey={appearance.workbenchSkin}
                  cardSelection={cardSelection} savingCard={savingCard} onSaveCard={saveSelectedCard} onApplyCardChange={applyCardChange} onRemoveCard={removeUsedCard} onCardLibrary={field=>{const el=document.getElementById(promptElementId(field));if(el)promptSelection.current={id:el.id,field,label:el.getAttribute('aria-label'),start:el.selectionStart,end:el.selectionEnd};setFeature({type:'library'});}} onEditCard={editUsedCard} onPickCard={pickQuickCard} libraryRevision={libraryRevision}
                />
                {androidLayout&&<section className="android-settings-inline" aria-label="生成参数"><h3>生成参数</h3>              <div className="inspector-settings-content" hidden={!androidLayout&&settingsHidden}>
              {!narrowWorkbench&&!settingsHidden&&!isPrecureSkin(appearance.workbenchSkin)&&!isExstiaSkin(appearance.workbenchSkin)&&<ThemeInspectorArt skin={appearance.workbenchSkin}/>}
              {(androidLayout||!settingsHidden)&&<>
              {basicMode&&<p className="share-basic-note">新手模式保留常用设置。<button onClick={switchBasic}>展开高级参数</button></p>}
              <SettingsPanel
                suggestionMode={suggestionMode} onSuggestionMode={setSuggestionMode} onToggleSuggestions={enabled=>setSuggestionMode(enabled?lastSuggestionMode.current:"off")}
                comparisonEnabled={comparison.config.enabled}
                state={editState}
                update={update}
                setState={comparison.setEffective}
                onJSON={() => setJsonOpen(true)}
              >
                <ComparisonControls comparison={comparison} base={state}/>
                {!comparison.config.enabled&&(preview?.novelai?.body?.parameters?.n_samples??editState.n)>1&&
                  <OpusBatchControls enabled={opusBatch} onChange={changeOpusBatch} disabled={busy||comparison.busy} reason={batchReason}/>}
              </SettingsPanel>
              </>}
              </div></section>}
              </div>
              </div>
              <div className="generate-dock">
                <div className="prompt-dock-options">
                  {!androidLayout&&status?.retryBeforeSend&&!comparison.config.enabled&&(
                    <label className="toggle retry-before-send" title="仅在确认请求未发送时重试。">
                      <input type="checkbox" checked={retryUnsent} disabled={busy||comparison.busy}
                        aria-description="仅在确认请求未发送时重试。" onChange={event=>changeRetryUnsent(event.target.checked)}/>
                      <span>仅未发出时重试</span>
                    </label>
                  )}
                  <Toggle label="自动添加质量标签" checked={editState.quality} onChange={v=>update('quality',v)}/>
                  {tab==='prompt'&&<button className="text-button" onClick={addCharacter}><Plus size={13}/>添加角色</button>}
                </div>
                <button
                  className="primary generate"
                  aria-label={generateLabel}
                  aria-describedby="generation-cost-estimate"
                  title="生成图像（Ctrl + Enter）；右侧为本次预计消耗的 Anlas"
                  disabled={busy || comparison.busy || !!connection.blocked}
                  onClick={generate}
                >
                  {busy || comparison.busy ? (
                    <LoaderCircle className="spin" size={20} />
                  ) : (
                    <Sparkles size={20} />
                  )}
                  <span className="generate-label">{generateLabel}</span>
                  <GenerationCostBadge skin={appearance.workbenchSkin} amount={totalQuote} busy={busy||comparison.busy} comparison={comparison.config.enabled} policy={anlas?.pricingPolicy||'opus'}/>
                  <ThemeGenerateFrame skin={appearance.workbenchSkin}/><ExstiaGenerateBadge skin={appearance.workbenchSkin}/>
                </button>
                <GenerationLine estimate={estimate} params={params} config={comparison.config}
                  cacheOnly={privacy.cacheOnly} remaining={anlas?.budget?.remaining} onDetails={()=>setFeature({type:'anlas'})}
                  busy={busy||comparison.busy} wait={wait} warning={busy||comparison.busy?'':dockWarning}/>
              </div>
              <ThemeGenerationKeepsake skin={appearance.workbenchSkin}/>
              <ThemeDockDecoration skin={appearance.workbenchSkin}/>
            </aside>
            <section className="canvas-column">
              <ThemeCanvasFraming skin={appearance.workbenchSkin}/>
              <div className={`canvas-toolbar${state.mode!=="generate"?" image-mode-toolbar":""}`}>
                <span className="canvas-heading">
                  <ImageIcon size={15} />{" "}
                  {editingPositions ? "角色定位" : state.mode === "infill"
                    ? "蒙版画布"
                    : state.mode === "img2img"
                      ? "图生图"
                      : "图像预览"}
                  {selected && !viewPending && !editingPositions && !(comparison.record&&showComparison) && !(state.mode!=="generate"&&viewSource) && selected.durationMs>0 && <small className="generation-duration">生成 {(selected.durationMs/1000).toFixed(1)}s</small>}
                </span>
                <div>
                  {state.mode!=="generate"&&<><button onClick={()=>exitImageMode()} aria-label={state.mode==='infill'?'退出局部重绘，返回文生图':'退出图生图，返回文生图'}>退出{state.mode==='infill'?'局部重绘':'图生图'}</button><button onClick={()=>{setViewPending(false);setShowComparison(false);setViewSource(viewPending?true:!viewSource);followResults.current=false;}}>{viewSource&&!viewPending?'查看结果':'编辑输入图'}</button></>}
                  {comparison.record&&<button onClick={()=>setShowComparison(v=>!v)}>{showComparison?'查看单图':'查看对照'}</button>}
                  <ImageViewControls interaction={imageInteraction} onInteraction={setImageInteraction} viewer={imageViewer} scale={viewScale} enabled={Boolean(activeImage&&!editingPositions&&!(comparison.record&&showComparison)&&!(state.mode!=="generate"&&viewSource))} focused={viewerFocused} onFocus={()=>{setMobile('canvas');setViewerFocused(value=>!value);}} compareAvailable={sourceCompareAvailable} comparing={sourceCompare&&sourceCompareAvailable} onCompare={()=>setSourceCompare(value=>!value)}/>
                </div>
              </div>
              {pending?.status==='failed'&&!viewPending&&<div className="fx-failed-task"><GenerationFailure job={pending} onRecover={recoverImage} recovering={recovering}/></div>}
              {!viewerFocused&&resultVisible&&activeImage&&<ResultContext key={selected.id+':'+index} entry={selected} index={index} image={activeImage} editor={editState} variant={comparison.config.enabled?comparison.variant:''} running={busy||comparison.busy} arrivals={arrivals} onLatest={()=>stableHistorySelect(arrivals.latest,{imageIndex:0})}/>}
              {editingPositions?<div className="canvas position-mode"><CharacterPositionCanvas grid={isV45(requestModel(editState))} key={comparison.config.enabled?comparison.variant:"A"} width={editState.width} height={editState.height} characters={editState.characters} selectedId={positionCharacter} onSelect={setPositionCharacter} onMove={moveCharacter} onFinish={()=>setEditingPositions(false)}/></div>:comparison.record&&showComparison?<ComparisonBoard key={comparison.record.id} onRecover={recoverImage} recovering={recovering} picks={picks} comparison={comparison} onSelect={r=>selectBatchResult(history.find(h=>h.id===r.id)||r)} onSave={saveResult}/>:<div
                className={`canvas ${state.mode !== "generate" ? "source-mode" : ""}${resultVisible&&activeImage?" has-artwork":""}`}
              >
                {viewPending && pending ? <PendingImage wait={wait} onRecover={recoverImage} recovering={recovering} job={pending} elapsed={elapsed} streamEvents={streamEvents} streamImage={streamImage} appearance={pendingAppearance} connectionError={remoteJob.connectionError} onStop={remoteJob.stop}/> : state.mode !== "generate" && viewSource ? (
                  <div className="source-workspace">
                    <ImageInput
                      label="源图像"
                      onInspect={inspector.inspectInput}
                      value={state.source}
                      onChange={(v, m) => {
                        if(!v){exitImageMode(true);return;}
                        setState((s) => ({
                          ...s,
                          source: v || "",
                          mask: "",
                          ...(m
                            ? {
                                width: Math.max(
                                  64,
                                  Math.min(4096, Math.round(m.width / 64) * 64),
                                ),
                                height: Math.max(
                                  64,
                                  Math.min(
                                    4096,
                                    Math.round(m.height / 64) * 64,
                                  ),
                                ),
                              }
                            : {}),
                        }));
                      }}
                    />
                    {state.mode === "infill" && state.source && (
                      <InpaintHandoffCard
                        source={state.source}
                        mask={state.mask}
                        width={state.width}
                        height={state.height}
                        onEdit={editInpaintMask}
                      />
                    )}
                    <small>源图按目标宽高缩放后提交；白色蒙版区域重绘。</small>
                    {activeImage && (
                      <div className="source-result">
                        <h3>最近结果</h3>
                        <img src={activeImage.url} alt="图生图或重绘结果" />
                      </div>
                    )}
                  </div>
                ) : selectionHidden ? <p className="fx-private-note">{picksPending?'正在确认本地挑片状态':'私密图已隐藏'}</p> : activeImage ? (
                  <ImageViewport interaction={imageInteraction} onImageDragStart={event=>startResultImageDrag(event,selected,index)} onImageDragEnd={endResultImageDrag} key={`${selected.id}:${index}:${activeImage.url}`} ref={imageViewer} src={activeImage.url} alt={`生成结果 ${index+1}`} onScaleChange={setViewScale} compareSrc={sourceCompare&&sourceCompareAvailable?state.source:''} compareLabel="当前源图"/>
                ) : (
                  <div className="empty-canvas">
                    <div className="empty-corners">
                      <ImageIcon size={42} strokeWidth={1.2} />
                      <h1>拖入图片，继续创作</h1>
                      <p>
                        读取提示词与生成参数
                        <br />
                        也可以从左侧写下新的画面。
                      </p>
                      <button
                        className="empty-import"
                        onClick={openInspector}
                      >
                        <Upload size={16} /> 上传图片 / 读取参数
                      </button>
                    </div>
                  </div>
                )}
              </div>}
              {selected && resultVisible && !selectionHidden && (
                <div className="result-actions">
                  {activeImage ? (
                    <>
                      <button
                        className="button"
                        data-character-role="save"
                        disabled={savingImage}
                        onClick={()=>saveResult()}
                        title={
                          savedToOutput
                            ? activeImage.savedPath
                            : `保存精选副本到 ${saveDirectory}`
                        }
                      >
                        <FolderOpen size={14} />{" "}
                        {savingImage
                          ? "保存中…"
                          : savedToOutput
                            ? "已保存 · 精选目录"
                            : "保存到精选目录"}
                      </button>
                      <button className="folder-shortcut" aria-label="打开图片所在文件夹" title="在文件资源管理器中定位这张图片" onClick={()=>openLocalFolder('image',{id:selected.id,index}).catch(e=>setError(e.message))}><FolderOpen size={17}/></button>
                      <a className="button" href={activeImage.url} aria-description="可能含提示词、种子等生成信息" title="原文件可能包含提示词、种子和其他生成信息"
                        download={
                          activeImage.savedName ||
                          activeImage.outputName ||
                          activeImage.name
                        }
                      >
                        <Download size={14} /> 下载副本（含参数）
                      </a>
                      {activeImage.outputDeferred&&<button disabled={savingImage} onClick={()=>saveResult(selected,index,true)}>补存到输出目录</button>}
                      {androidLayout ? <>
                        <button disabled={shareBlocked} title="生成去除文本元数据与像素隐写的 PNG 副本，原图不变" onClick={async()=>{try{await saveBlob(await cleanSharingImage(activeImage.url),'Lucifer-FX-share.png');}catch(e){setError(e.message);}}}>去参数分享</button>
                        <button title="保留原图和创作参数" onClick={async()=>{try{const r=await fetch(activeImage.url);if(!r.ok)throw Error("图片读取失败");await saveGallery(await r.blob(),activeImage.name||"Lucifer-FX.png");setNotice("已保存到系统相册 Pictures / Lucifer FX。");}catch(e){setError(e.message);}}}>保存到相册</button>
                        <button disabled={shareBlocked} onClick={async()=>{try{await shareBlob(await cleanSharingImage(activeImage.url),'Lucifer-FX-share.png');}catch(e){setError(e.message);}}}>系统分享（去参数）</button>
                      </> : <ShareExport key={selected.id+':'+index} image={activeImage} disabled={shareBlocked}/>}
                      <button onClick={() => useImage("img2img")}>
                        图生图
                      </button>
                      <button onClick={() => startInpaint()} title="在修图工坊中涂蒙版，打开时不会提交生成">
                        局部重绘
                      </button>
                      <button onClick={() => photoEditorFromImage(activeImage,'adjust',{entry:selected,index})} title="在修图工坊中调色、裁剪、打码、局部重绘或画质增强；原图不会被改动">
                        <WandSparkles size={14} /> 修图
                      </button>
                    </>
                  ) : null}
                  {resultRequestUrl(selected,index) && (
                    <>
                      <ResultRecipePopover
                        key={`${selected.id}:${index}`} selected={hiddenSibling?{...selected,rawUrl:undefined}:selected} index={index}
                        onLockSeed={seed=>{update('seed',Number(seed));setNotice(`已锁定 Seed：${seed}（其他参数未改动）。`);}}
                        onCreateB={()=>resultAction('B')}
                        onNotice={setNotice}
                        onError={setError}
                      />
                      <button disabled={comparisonBusy} onClick={() => restore(selected)}>
                        <RotateCcw size={14} /> 复用参数
                      </button>
                      {selected.images?.length>1&&selected.requestUrl&&<button disabled={comparisonBusy} onClick={()=>restore(selected,index,true)}>复用整批</button>}
                      <button onClick={()=>resultAction('preset')}>存为完整预设</button>
                    </>
                  )}
                  {!hiddenSibling && selected.rawUrl && !resultRequestUrl(selected,index) && (
                    <a href={selected.rawUrl} download>
                      原始响应
                    </a>
                  )}
                </div>
              )}
              {resultVisible&&!selectionHidden&&selected?.warnings?.map((w, i) => (
                <p className="compatibility-note" key={i}>
                  {w}
                </p>
              ))}
              {resultVisible && !selectionHidden && selected?.images?.length > 1 && (
                <div className="result-pages">
                  {selected.images.map((im, i) => im&&!im.deletedAt&&!picks.privateKeys.has(selected.id+':'+i)&&(
                    <button
                      className={i === index ? "selected" : ""}
                      key={im.url}
                      onClick={() => setIndex(i)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              )}
              {selected && resultVisible && !selectionHidden && !activeImage && (
                <details className="raw-result">
                  <summary>查看响应数据</summary>
                  <pre>
                    {(
                      selected.rawText ||
                      JSON.stringify(selected.json || selected, null, 2)
                    ).slice(0, 30000)}
                  </pre>
                </details>
              )}
              <OpusBatchResults picks={picks} job={picksPending?null:batchJob} onSelect={selectBatchResult} onStop={remoteJob.stop} onDismiss={dismissBatchResults} selectedId={selected?.id}/>
              {/* The separately released native Android app retains its horizontal history. */}
              {androidLayout&&<>
              <div className={`history-panel${historyCollapsed?' is-collapsed':''}`}>
                <div className="section-label" data-character-role="history">
                  <span>
                    <History size={14} /> 历史记录{" "}
                    <small>{historyPhase==='loading'&&!visibleHistory.length?'正在读取…':historyPhase==='error'?'读取失败':`${visibleHistory.length} 次请求`}</small>
                  </span>
                  <div className="history-actions"><button type="button" onClick={()=>setFeature({type:'generated-library'})}>搜索图库</button><button
                    title="刷新历史记录"
                    onClick={refreshHistory}
                  >
                    <RefreshCw size={14} />
                  </button>
                  <button type="button" title={historyCollapsed?"展开历史记录":"收起历史记录"} aria-label={historyCollapsed?"展开历史记录":"收起历史记录"} aria-expanded={!historyCollapsed} aria-controls="history-strip" onClick={toggleHistory}>{historyCollapsed?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button></div>
                </div>
                <div className="history-strip" id="history-strip" ref={historyStripRef} hidden={historyCollapsed}>
                  {pending && <button className={`history-item pending-history${viewPending?" selected":""}`} aria-label={pending.status==="failed"?"查看未完成任务":"查看正在生成的新图"} onClick={()=>{setEditingPositions(false);followResults.current=true;setViewPending(true);setShowComparison(false);imageViewer.current?.fit();}}><LoadingArtwork skinId={pendingAppearance.loadingSkin} elapsed={elapsed} failed={pending.status==='failed'} compact motion={appearance.motion}/></button>}
                  {visibleHistory.length ? (
                    visibleHistory.map((h) => (
                      <button
                        className={
                          !viewPending && selected?.id === h.id
                            ? "history-item selected"
                            : "history-item"
                        }
                        key={h.id}
                        onClick={()=>stableHistorySelect(h)}
                        title={`${h.prompt || h.endpoint || h.id}`}
                      >
                        {h.images?.some(image=>image&&!image.deletedAt) ? (
                          <img
                            src={h.images.find(image=>image&&!image.deletedAt).url}
                            alt="历史图像"
                            loading="lazy"
                          />
                        ) : (
                          <Code2 size={25} />
                        )}
                        <small>
                          {h.createdAt
                            ? new Date(h.createdAt).toLocaleTimeString(
                                "zh-CN",
                                { hour: "2-digit", minute: "2-digit" },
                              )
                            : "响应"}
                        </small>
                      </button>
                    ))
                  ) : (
                    <p className="history-empty">
                      {historyPhase==='loading'?'正在读取本地历史记录…':historyPhase==='error'?`历史暂时无法读取：${historyError}。可点击右上角刷新重试。`:'自动结果存入 output，点击保存才加入「精选目录」。'}
                    </p>
                  )}
                </div>
                {!historyCollapsed&&!picks.roundOnly&&historyNextCursor&&<button type="button" className="text-button" disabled={historyLoadingMore||historyPhase==='loading'} onClick={loadOlderHistory}>{historyLoadingMore?'正在读取更早记录…':'加载更早记录'}</button>}
                {!historyCollapsed&&historyError&&visibleHistory.length>0&&<small role="alert">{historyError}</small>}
              </div>
              </>}
            </section>
            <aside className={`right-panel inspector-switcher${inspectorTab==='history'?' inspector-history':''}${settingsHidden?" collapsed-inspector":""}`}>
              {!narrowWorkbench&&!settingsHidden&&inspectorTab!=='history'&&isPrecureSkin(appearance.workbenchSkin)&&<ThemeInspectorArt skin={appearance.workbenchSkin}/>}
              <div className="inspector-heading">
                {!narrowWorkbench&&!settingsHidden&&inspectorTab!=='history'&&isExstiaSkin(appearance.workbenchSkin)&&<ExstiaInspectorArt skin={appearance.workbenchSkin}/>}
                {!settingsHidden&&<div className="inspector-view-tabs" role="tablist" aria-label="右侧工作区"><button role="tab" aria-selected={inspectorTab==='settings'} onClick={()=>setInspectorTab('settings')}><SlidersHorizontal size={14}/>参数</button><button role="tab" aria-selected={inspectorTab==='history'} aria-controls="inspector-history" onClick={()=>setInspectorTab('history')}><History size={14}/>历史</button></div>}
                <button title={settingsHidden?"展开参数面板":"收起参数面板"} aria-label={settingsHidden?"展开参数面板":"收起参数面板"} aria-expanded={!settingsHidden} onClick={toggleSettings}>
                  {settingsHidden?<PanelRightOpen size={16}/>:<PanelRightClose size={16} />}
                </button>
              </div>
              {settingsHidden&&!narrowWorkbench&&<ThemeInspectorArt skin={appearance.workbenchSkin} compact/>}
              {settingsHidden&&<span className="collapsed-inspector-label">{inspectorTab==='history'?'历史记录':'生成设置'}</span>}
              {!androidLayout&&<>              <div className="inspector-settings-content" hidden={!androidLayout&&(settingsHidden||inspectorTab!=='settings')}>
              {!narrowWorkbench&&!settingsHidden&&inspectorTab!=='history'&&!isPrecureSkin(appearance.workbenchSkin)&&!isExstiaSkin(appearance.workbenchSkin)&&<ThemeInspectorArt skin={appearance.workbenchSkin}/>}
              {(androidLayout||!settingsHidden)&&<>
              {basicMode&&<p className="share-basic-note">新手模式保留常用设置。<button onClick={switchBasic}>展开高级参数</button></p>}
              <SettingsPanel
                suggestionMode={suggestionMode} onSuggestionMode={setSuggestionMode} onToggleSuggestions={enabled=>setSuggestionMode(enabled?lastSuggestionMode.current:"off")}
                comparisonEnabled={comparison.config.enabled}
                state={editState}
                update={update}
                setState={comparison.setEffective}
                onJSON={() => setJsonOpen(true)}
              >
                <ComparisonControls comparison={comparison} base={state}/>
                {!comparison.config.enabled&&(preview?.novelai?.body?.parameters?.n_samples??editState.n)>1&&
                  <OpusBatchControls enabled={opusBatch} onChange={changeOpusBatch} disabled={busy||comparison.busy} reason={batchReason}/>}
              </SettingsPanel>
              </>}
              <LLMExtension/>
              </div></>}
              {!androidLayout&&<div id="inspector-history" className="inspector-history-content" hidden={settingsHidden||inspectorTab!=='history'} role="tabpanel" aria-label="历史侧边栏">
                <HistorySidebar picks={picks} active={!settingsHidden&&inspectorTab==='history'} history={visibleHistory} phase={historyPhase} error={historyError} nextCursor={picks.roundOnly?null:historyNextCursor} loadingMore={historyLoadingMore} scrollRef={historyStripRef} selectedId={selected?.id} selectedIndex={index} pending={pending} viewPending={viewPending} elapsed={elapsed} appearance={appearance} pendingAppearance={pendingAppearance} onRefresh={stableHistoryRefresh} onOlder={stableHistoryOlder} onSearch={stableHistorySearch}
                  onPending={stableHistoryPending}
                  onSelect={stableHistorySelect}
                  onImageDragStart={startResultImageDrag} onImageDragEnd={endResultImageDrag} restoreDisabled={comparisonBusy}
                  onQuickAction={stableHistoryQuick} preciseAvailable={supportsPreciseReference(editState.model,editState.mode)&&(editState.precise?.length||0)<MAX_PRECISE_REFERENCES}/>
              </div>
              }
              {!settingsHidden&&inspectorTab!=='history'&&<ThemeDockDecoration skin={appearance.workbenchSkin} side="right"/>}
            </aside>
          </main>
      </div>
      {page !== "studio" && (
        <ToolsPanel
          promptLayout={promptLayout.preferences} onPromptLayout={promptLayout.setMode} promptLayoutError={promptLayout.error}
          generationState={editState} updateGeneration={update} onGenerationJSON={()=>setJsonOpen(true)} generationTarget={comparison.config.enabled?comparison.variant:"A"}
          model={state.model}
          onSubmit={submit}
          busy={busy}
          onError={setError}
          source={toolImage}
          onSource={setToolImage}
          initialPayload={preview || {}}
          result={selectionHidden||!selected?null:{...selected,images:selected.images?.filter((im,i)=>im&&!im.deletedAt&&!picks.privateKeys.has(selected.id+':'+i)),rawUrl:hiddenSibling?undefined:selected.rawUrl}}
          onUseResult={activeImage&&resultVisible?()=>useImage('tools'):null}
          onInspect={inspector.inspectInput}
          onSaveImage={saveResult}
        />
      )}
      <footer className="statusbar">
        <span
          className="save-directory"
          title={privacy.cacheOnly?'此标签页新图仅保留历史缓存，手动保存不受影响':status?.autoSaveOutput===false?`自动输出已关闭，图片保留在历史缓存；主动保存：${saveDirectory}`:`自动输出：${outputDirectory}；主动保存：${saveDirectory}`}
        >
          <button className="folder-shortcut" aria-label="打开自动输出目录" title="打开自动输出目录" onClick={()=>openLocalFolder('output').catch(e=>setError(e.message))}><FolderOpen size={15}/></button> {privacy.cacheOnly?"本页仅存缓存 · 未自动写入":status?.autoSaveOutput===false?"自动输出已关闭 · 历史缓存保留":"自动输出"} <strong>{outputDirectory.split(/[\\/]/).filter(Boolean).slice(-2).join(" / ")}</strong>
          <span>· 主动保存到 {saveDirectory.split(/[\\/]/).filter(Boolean).at(-1)}</span><button className="folder-shortcut" aria-label="保存位置设置" title="修改图片保存位置" onClick={()=>setFeature({type:'settings',initialTab:'storage'})}>保存位置</button>
        </span>
        <span>
          {status?.keyConfigured ? `本地工作台 · ${modelSpec(state.model).name.replace('NovelAI Diffusion ','')}` : connection.localPhase==='loading'?"正在读取本地状态…":connection.localPhase==='error'?"本地服务未连接":"等待配置 API"}
        </span>
        <a
          href="https://docs.novelai.net/en/image/"
          target="_blank"
          rel="noreferrer"
        >
          NovelAI 使用指南 ↗
        </a>
        <span className="author-signature" aria-label="Lucifer FX">Lucifer FX</span>
      </footer>
      <PickDialog picks={picks} onSelect={(entry,i)=>{setFeature(null);stableHistorySelect(entry,{imageIndex:i});}} onRestore={(entry,i)=>restore(entry,i)} onEdit={item=>{setFeature(null);photoEditorFromImage(item.entry.images[item.image_index],'adjust',{entry:item.entry,index:item.image_index});}}/>
      <PrivacyGuard settings={privacyOpen} onClose={()=>setPrivacyOpen(false)} running={busy||comparisonBusy} progress={busy&&pending?.batch?pending.batch.items.filter(i=>i.status==='success').length+'/'+pending.batch.items.length:''} onStop={comparison.busy?comparison.stop:busy&&pending?.batch?()=>remoteJob.stop():undefined}/>
      <ComparisonConfirmation comparison={comparison}/>
      {resetAnlas&&<ResetAnlasDialog onClose={()=>setResetAnlas(false)} onReset={ledger=>{setAnlas(ledger);setResetAnlas(false);setNotice('已重置累计；余额、报价与消费记录保留。');}}/>}
      {!releaseOpen&&!releaseCenterOpen&&<UpdateNotification release={appUpdate.notification} onOpen={()=>setReleaseCenterOpen(true)} onDismiss={appUpdate.dismissNotification}/>}
      {releaseCenterOpen&&<Suspense fallback={null}><ReleaseCenter open={releaseCenterOpen} onClose={()=>setReleaseCenterOpen(false)} appUpdate={appUpdate}/></Suspense>}
      {!privacy.covered&&releaseOpen&&<ReleaseNotesDialog release={RELEASE_NOTES} onClose={closeReleaseNotes}/>}
      {feature?.type==='style-draw'&&<Suspense fallback={<div className="feature-loading">正在打开画风抽卡…</div>}>
        <StyleDraw prompt={editState.prompt} comparison={comparison} onClose={()=>setFeature(null)}
          model={isV45(requestModel(editState))?'n45':'n5'} initialText={feature.text} clipboard={feature.clipboard}
          trial={{model:editState.model,effort:editState.effort,anlas,blocked:testBlocked,records:testRecords,submit:submitStyleTest,reconnecting:remoteJob.connectionError,stop:()=>remoteJob.stop({cancelCurrent:true})}}
          onApply={applyDraw} onCompare={prepareDrawComparison} onSaved={()=>setLibraryRevision(v=>v+1)}
          onImport={file=>{setFeature(null);return inspectImage(file);}}/>
      </Suspense>}
      <AtlasWorkspace open={feature?.type==='atlas'} onClose={()=>setFeature(null)} onDraw={text=>setFeature({type:'style-draw',text})} onCollect={seed=>setFeature({type:'library',seed})} onImport={file=>{setFeature(null);return inspectImage(file);}} onUseReference={useAtlasReference}/>
      <DanbooruWorkspace open={feature?.type==='danbooru'} onClose={()=>setFeature(null)} onCollect={seed=>setFeature({type:'library',seed})} onUseReference={useDanbooruReference}/>
      {feature&&feature.type!=='style-draw'&&feature.type!=='atlas'&&feature.type!=='danbooru'&&<FeatureDialog title={feature.type==='generated-library'?'生成图库':feature.type==='shortcuts'?'快捷键速查':feature.type==='agent'?'Agent / MCP 配置助手':feature.type==='settings'?'应用设置与教程':feature.type==='glossary'?'中文释义':feature.type==='appearance'?'皮肤与加载画面':feature.type==='anlas'?'Anlas 记录与估算':feature.type==='danbooru'?'D站图库':feature.type==='atlas'?'法典图鉴':feature.type==='atlas-favorites'?'素材收藏':feature.type==='drafts'?'创作草稿':'卡片 / 完整预设'} onClose={()=>setFeature(null)} error={error} onClearError={()=>setError('')}><Suspense fallback={<div className="feature-loading">正在打开面板…</div>}>
        {feature.type==='shortcuts'&&<ShortcutHelpDialog/>}
        {feature.type==='settings'&&<ShareSettings value={shareSettings||{provider:'official',baseURL:'https://image.novelai.net',beginner:basicMode}} onSaved={settingsSaved} onClose={()=>setFeature(null)} initialTab={feature.initialTab}/>}
        {feature.type==='glossary'&&<GlossaryPanel text={feature.text||''}/>}
        {feature.type==='appearance'&&<AppearancePanel value={appearance} onChange={updateAppearance} error={appearanceError}/>}
        {feature.type==='atlas-favorites'&&<AtlasFavoritesPanel onCollect={seed=>setFeature({type:'library',seed})} onImport={file=>{setFeature(null);return inspectImage(file);}} onUseReference={useAtlasReference}/>}
        {['library','drafts'].includes(feature.type)&&<LibraryPanel key={feature.type} initialTab={feature.type==='drafts'?'drafts':'cards'} seed={feature.seed} editorState={editState} draftState={state} comparisonConfig={comparison.config} onApply={applyLibrary} onError={setError} onSaved={syncCardLabels} onChanged={()=>setLibraryRevision(v=>v+1)}/>}
        {feature.type==='agent'&&<AgentSetupPanel/>}
        {feature.type==='generated-library'&&<GeneratedLibraryPanel picks={picks} onChanged={()=>{setSelected(null);setIndex(0);void refreshHistory(true);}} onError={setError} onSelect={(entry,index)=>{stableHistorySelect(entry,{imageIndex:index});setFeature(null);}} onEdit={item=>photoEditorFromImage({url:item.url,name:item.filename,width:item.width,height:item.height},'adjust',{key:item.result_id+':'+item.image_index})} onRestore={(entry,i)=>restore(entry,i)}/>}

        {feature.type==='anlas'&&<AnlasPanel payload={preview} estimate={estimate} ledger={anlas} onError={setError} onChanged={setAnlas} onReset={()=>setResetAnlas(true)}/>}
      </Suspense></FeatureDialog>}
      {photoEditor&&<Suspense fallback={null}><PhotoEditorDialog shareBlocked={picksPending||picks.allPrivateKeys.has(photoEditor.origin?.key||photoEditor.origin?.entry?.id+':'+photoEditor.origin?.index)} key={photoEditor.key} initialImage={photoEditor.image} initialMode={photoEditor.mode} initialMask={photoEditor.mask||null} initialTarget={photoEditor.target}
        workshop={!androidLayout ? {base:editState,ledger:anlas,run:runWorkshop,job:photoEditor.job,elapsed,save:saveResult,saving:savingImage,saveDirectory,
          blocked:testBlocked||(!status?.blendInpaint?'请更新并重启本地服务以启用工坊重绘。':''),
          connectionError:remoteJob.connectionError,stop:()=>remoteJob.stop({cancelCurrent:true}),
          isPrivate:id=>picksPending||picks.allPrivateKeys.has(id+':0')} : null}
        initialPrompt={editState.prompt||''} initialNegative={editState.negative||''} initialParams={{strength:editState.mode === "generate" ? 1 : editState.strength,noise:editState.noise}} onApplyEnhance={result=>acceptEditedSource('img2img',result,{enhance:true})} onClose={()=>setPhotoEditor(null)} onApplyInpaint={result=>acceptEditedSource('infill',result)} onSendToImg2Img={result=>acceptEditedSource('img2img',result)} onSendToReference={sendEditedReference}/></Suspense>}
      {importCandidate && (
        <ImageImportDialog
          inspector={inspector}
          candidate={importCandidate}
          onClose={closeImageImport}
          onApply={importImageParameters}
          onUseImage={useImportedImage}
          onUseReference={useImportedReference}
        />
      )}
      <dialog
        ref={dialogRef}
        onCancel={() => setJsonOpen(false)}
        className="json-dialog"
      >
        <div className="dialog-heading">
          <h2>完整请求预览</h2>
          <button aria-label="关闭 JSON" onClick={() => setJsonOpen(false)}>
            <X size={20} />
          </button>
        </div>
        <p>
          发送到 /v1/images/generations。随机 seed
          在提交时确定；长图像数据仅在此预览中省略。
        </p>
        <pre>{previewError || safePreview(preview)}</pre>
        <div className="dialog-actions">
          <button
            onClick={() =>
              downloadJSON(
                buildRequest(editState, { resolveSeed: true }),
                "NovelAI-请求.json",
              ).catch(e=>setError(e.message))
            }
          >
            导出完整 JSON
          </button>
          <button
            onClick={() => {
              setJsonOpen(false);
              setPage("tools");
            }}
          >
            打开 API 工作台
          </button>
        </div>
      </dialog>
    </div>
  );
}
