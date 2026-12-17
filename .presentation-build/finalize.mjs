import { finalizePresentation } from "file:///C:/Users/satya/.codex/plugins/cache/openai-primary-runtime/presentations/26.1130.10127/skills/presentations/container_tools/artifact_tool_utils.mjs";
const root="D:/civicproof";
const skill="C:/Users/satya/.codex/plugins/cache/openai-primary-runtime/presentations/26.1130.10127/skills/presentations";
const python="C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt/dependencies/python/python.exe";
const result=await finalizePresentation({
  workspaceDir:root,candidatePath:root+"/.presentation-build/candidate.pptx",
  finalPath:root+"/deliverables/CivicProof-PS6.pptx",
  pythonExecutable:python,
  integrityValidatorPath:skill+"/container_tools/inspect_presentation_package_integrity.py",
  layoutValidatorPath:skill+"/container_tools/inspect_presentation_layout_geometry.py",
  layoutArgs:["--expected-slide-size-emu","12192000,6858000","--validate-bullet-geometry"],
  explicitTotalSlideCount:9,
  requiredNativeTableOwnerSlides:[],requiredNativeChartOwnerSlides:[],
  fontPolicy:{basis:"design",families:["Arial"]},verifyArtifactToolImport:true,
  receiptPath:root+"/.presentation-build/validation.json"
});
console.log(JSON.stringify(result));
