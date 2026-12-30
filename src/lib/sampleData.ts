import { AppData, AppSettings, Article } from '../types';

export const DEFAULT_SETTINGS: AppSettings = {
  accent: 'uk',
  speechRate: 1.0,
  targetRetention: 0.9,
  dailyNewLimit: 30,
  fontSize: 18,
  inspectorWidth: 420,
  inspectorScale: 1.1,
  articleListCollapsed: false,
  theme: 'light',
  ai: {
    enabled: false,
    provider: 'zhipu',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    apiKey: '',
    model: 'glm-4-flash',
    useForTranslation: true
  }
};

export interface BuiltinArticleTemplate {
  id: string;
  title: string;
  category: Article['category'];
  source: string;
  content: string;
}

export const BUILTIN_ARTICLE_LIBRARY: BuiltinArticleTemplate[] = [
  {
    id: 'sample-ielts-1',
    title: '[雅思阅读] Cognitive Offloading and Modern Memory',
    category: 'ielts',
    source: 'IELTS Academic Reading Style · 认知科学',
    content: `Throughout human history, societies have relied on external artefacts to compensate for the inherent fragility of biological memory. From knotted cords in ancient Andean civilizations to printed encyclopaedias, these tools enabled individuals to store vast repositories of knowledge without overburdening working memory. Cognitive scientists refer to this phenomenon as cognitive offloading—the deliberate use of physical action or external devices to reduce the mental demand of a task.

In the digital era, however, the ubiquity of smartphones and instantaneous search engines has sparked vigorous debate among psychologists. Critics contend that habitual reliance on algorithmic retrieval erodes long-term consolidation, fostering an illusion of competence in which people mistake easy access to information for genuine understanding. Empirical studies demonstrate that when participants anticipate that facts will remain searchable online, they tend to retain where the information is located rather than the substantive content itself.

Conversely, a growing body of neurocognitive research suggests that offloading is not inherently detrimental. By delegating rote recall to reliable external systems, learners can allocate scarce attentional resources toward higher-order reasoning, synthesis, and creative problem-solving. Rather than diminishing human intellect, well-designed retrieval tools—particularly those incorporating spaced repetition—can calibrate memory durability and reinforce durable semantic networks.`
  },
  {
    id: 'sample-ielts-2',
    title: '[雅思阅读] Urban Microclimates and Sponge Cities',
    category: 'ielts',
    source: 'IELTS Academic Reading Style · 城市生态',
    content: `As rapid urbanization transforms permeable landscapes into expanses of asphalt and concrete, metropolitan regions increasingly suffer from the dual hazards of urban heat islands and flash flooding. Impervious surfaces absorb solar radiation throughout the day and release heat gradually after sunset, elevating nocturnal temperatures by several degrees compared with surrounding rural areas. Simultaneously, stormwater that once infiltrated natural soil is diverted into overburdened drainage pipes, precipitating severe inundations during extreme rainfall.

To mitigate these compounding vulnerabilities, urban planners have championed the concept of "sponge cities"—metropolises engineered to absorb, filter, and retain rainwater where it falls. By integrating permeable pavements, sunken bioswales, restored wetlands, and vegetated rooftops into dense neighborhoods, municipalities can attenuate peak runoff while replenishing depleted groundwater aquifers.

Nevertheless, implementing green infrastructure at a metropolitan scale entails formidable institutional and financial hurdles. Retrofitting historic districts with subterranean retention basins demands substantial capital investment and sustained coordination across municipal agencies. Even so, longitudinal cost-benefit assessments consistently corroborate that ecological flood management yields enduring economic dividends, curbing property damage while enhancing public health and urban biodiversity.`
  },
  {
    id: 'sample-ielts-3',
    title: '[雅思阅读] The Paradox of Automation and Skill Erosion',
    category: 'ielts',
    source: 'IELTS Academic Reading Style · 科技与社会',
    content: `Decades ago, ergonomics researchers articulated a counterintuitive principle known as the "ironies of automation." When engineers automate routine operational procedures to eliminate human error, human operators are relegated to a passive supervisory role. Paradoxically, this arrangement demands heightened vigilance precisely under conditions that induce monotony and attentional drift.

When an automated system encounters an anomalous scenario outside its programmed parameters, control is abruptly handed back to the human supervisor. Yet because prolonged automation deprives practitioners of hands-on practice, their manual proficiency and situational intuition inevitably atrophy. Aviation incident investigations and clinical decision-support studies alike reveal that overly opaque algorithms can foster complacency, tempting experts to accept flawed recommendations without rigorous scrutiny.

Addressing this dilemma requires shifting from full replacement toward human-centered collaborative design. Interfaces that make underlying model uncertainty transparent, preserve meaningful operator engagement, and provide timely diagnostic feedback allow humans and intelligent systems to complement rather than undermine each other's capabilities.`
  },
  {
    id: 'sample-ielts-4',
    title: '[雅思阅读] Self-Healing Roman Concrete and Ancient Engineering',
    category: 'ielts',
    source: 'IELTS Academic Reading Style · 材料与历史',
    content: `Modern Portland cement structures exposed to harsh marine environments typically deteriorate within a few decades as saltwater penetrates microscopic fissures and corrodes internal steel reinforcement. Remarkably, however, numerous ancient Roman piers, aqueducts, and domed sanctuaries have withstood two millennia of wave erosion and seismic stress with minimal structural degradation.

For years, materials scientists attributed this extraordinary longevity primarily to pozzolanic volcanic ash sourced near Naples. Recent spectroscopic analyses, however, uncovered a pivotal overlooked ingredient: millimeter-scale white lime clasts previously dismissed as evidence of sloppy mixing. Researchers discovered that Roman builders likely employed "hot mixing," blending quicklime directly with volcanic ash and water at elevated temperatures.

This exothermic reaction embedded reactive calcium-rich nodules throughout the mortar matrix. Whenever micro-cracks eventually form due to weathering, infiltrating moisture dissolves these dormant lime pockets, triggering recrystallization that autonomously seals fissures before they propagate. Adapting this self-healing chemistry could dramatically extend the lifespan of contemporary infrastructure while curbing the carbon footprint of global cement production.`
  },
  {
    id: 'sample-paper-1',
    title: '[学术阅读] Distributed Consensus and Fault-Tolerant Systems',
    category: 'paper',
    source: 'CS / Systems & Algorithms Reading',
    content: `Modern cloud infrastructure relies heavily on distributed storage and computation clusters that must remain operational even when individual servers crash or network links experience unpredictable delays. Achieving agreement among independent nodes under partial failures—known as the consensus problem—constitutes one of the foundational challenges in computer science.

Early theoretical investigations established that in a purely asynchronous network, no deterministic protocol can guarantee both safety and liveness if even a single process fails unexpectedly. To navigate this impossibility boundary, practical consensus algorithms such as Paxos and Raft relax timing assumptions by using randomized timeouts and leader election to coordinate replicated state machines.

By decoupling log replication from leader failover and enforcing strict quorum intersections, contemporary consensus protocols ensure linearizable consistency without sacrificing fault tolerance. Ongoing research continues to refine Byzantine fault-tolerant variants capable of withstanding arbitrary or malicious node behavior at global scale.`
  },
  {
    id: 'sample-paper-2',
    title: '[学术阅读] Efficient Memory Hierarchies in Modern Hardware',
    category: 'paper',
    source: 'CS / Computer Architecture Reading',
    content: `Over the past several decades, processor arithmetic throughput has advanced far more rapidly than off-chip memory bandwidth, giving rise to a persistent performance gap commonly termed the "memory wall." Consequently, the runtime efficiency of data-intensive applications is frequently constrained not by floating-point operations, but by the latency and energy cost of shuttling bytes between main memory and compute units.

Computer architects mitigate this bottleneck through multi-level cache hierarchies that exploit spatial and temporal locality—the empirical observation that programs tend to reuse recently accessed addresses and neighboring memory blocks. Hardware prefetchers, out-of-order execution pipelines, and software-level tiling strategies further overlap data movement with useful computation.

As scientific simulations and neural workloads continue to expand in scale, emerging paradigms such as near-memory processing and high-bandwidth stacked memory aim to bring computation physically closer to data, reshaping how algorithms are designed and evaluated.`
  },
  {
    id: 'sample-paper-3',
    title: '[学术阅读] Calibration and Reliability in Statistical Machine Learning',
    category: 'paper',
    source: 'CS / Machine Learning General Reading',
    content: `Predictive accuracy has long served as the primary yardstick for comparing statistical learning models across benchmark datasets. Yet in high-stakes applications ranging from clinical triage to financial risk modeling, knowing when a model is uncertain is just as critical as maximizing its overall hit rate.

A classifier is considered well calibrated when its predicted confidence scores accurately mirror empirical correctness frequencies—for instance, predictions assigned an 80 percent probability should prove right roughly four times out of five. Empirical audits have revealed that modern over-parameterized models often produce sharply overconfident estimates, particularly when encountering distribution shifts outside their training domain.

Post-hoc recalibration methods such as temperature scaling, together with Bayesian approximations and conformal prediction intervals, provide principled mechanisms to quantify predictive reliability. Integrating rigorous uncertainty checks into automated decision pipelines allows human practitioners to defer ambiguous cases for closer inspection.`
  },
  {
    id: 'sample-exam-1',
    title: '[考博英语] Reforming Academic Evaluation Beyond Citation Metrics',
    category: 'exam',
    source: '考博英语阅读/翻译高频主题',
    content: `For more than half a century, quantitative bibliometric indicators such as journal impact factors and citation counts have served as convenient proxies for evaluating scholarly excellence. While these metrics streamline administrative decisions in hiring, promotion, and grant allocation, an overreliance on numerical scores has inadvertently distorted research incentives across disciplines.

Critics observe that metric-driven evaluation encourages short-term incremental publications over ambitious, high-risk investigations whose significance may take years to materialize. Moreover, raw citation volumes often reflect field size and topical popularity rather than methodological rigor or reproducibility, placing foundational theoretical work at a systematic disadvantage.

In response, leading universities and funding agencies worldwide are advocating balanced assessment frameworks that combine qualitative peer review with transparent open-science practices. Recognizing reproducible datasets, open-source software, and genuine societal impact alongside landmark papers is increasingly regarded as essential to restoring integrity and creativity to scientific inquiry.`
  },
  {
    id: 'sample-exam-2',
    title: '[考博英语] Sustainable Computing and the Energy Footprint of AI',
    category: 'exam',
    source: '考博英语阅读/翻译高频主题',
    content: `The exponential proliferation of large-scale foundation models has triggered an unprecedented surge in electricity and water consumption across hyperscale data centers. Training frontier neural networks now consumes megawatt-hours of power, prompting urgent scrutiny over whether the trajectory of modern artificial intelligence can be reconciled with global decarbonization commitments.

Addressing the environmental footprint of computing requires coordinated breakthroughs spanning hardware architecture, algorithmic efficiency, and energy policy. On the algorithmic front, model quantization, structured pruning, sparse routing, and lightweight adaptation techniques substantially curtail inference latency and energy expenditure without sacrificing predictive fidelity.

Equally decisive is the transition toward carbon-aware workload scheduling, wherein non-urgent training jobs are dynamically shifted to regions and time windows with abundant renewable electricity. Ultimately, sustainable computing will be judged not merely by peak benchmark scores, but by the capability achieved per joule of energy consumed.`
  },
  {
    id: 'sample-interview-1',
    title: '[英文面试模板] Academic Self-Introduction & Study Plan',
    category: 'interview',
    source: 'Graduate / PhD Interview Speaking Template',
    content: `Good morning, professors. Thank you very much for giving me this opportunity to introduce myself. I am currently completing my graduate studies, where I have developed a strong foundation in theoretical analysis, experimental design, and independent problem-solving.

During my previous research training, I focused on identifying practical bottlenecks in existing methodologies, formulating reproducible baselines, and validating proposed improvements through systematic empirical evaluations. Collaborating closely with advisors and peers taught me how to communicate complex technical arguments clearly and respond constructively to critical feedback.

Looking ahead to my doctoral studies, I am eager to deepen my methodological rigor, tackle open foundational questions in my chosen field, and contribute high-impact scholarly work that bridges theory with real-world applications.`
  }
];

export function createSampleArticles(): Article[] {
  const now = new Date().toISOString();
  return BUILTIN_ARTICLE_LIBRARY.map((tpl) => ({
    ...tpl,
    readingStatus: 'unread',
    createdAt: now,
    updatedAt: now
  }));
}

export function createInitialAppData(): AppData {
  return {
    version: 1,
    starterSeeded: true,
    articles: createSampleArticles(),
    vocab: [],
    settings: DEFAULT_SETTINGS,
    dailyActivity: {}
  };
}
