/**
 * Three built-in lessons. They are served by the API under ids demo-heart,
 * demo-plant-cell and demo-digestive, so the student side can be built and demoed
 * before any teacher tooling or database exists. Drawings in public/demo/*.svg are
 * GENERATED from these polygons (npm run demo:svg), so shapes always line up.
 *
 * Square images (1000x1000) => y runs 0..100, same as x.
 * Later parts sit on top of earlier ones (cell wall first, organelles after).
 * Hindi text was written by us, not a native reviewer: have a Hindi speaker check it.
 */
import type { Lesson, Part } from "./schema.js";

type P = Omit<Part, "info" | "nameHi" | "infoHi"> & Pick<Part, "info" | "nameHi" | "infoHi">;

const heartParts: P[] = [
  { id: "heart-svc", name: "Superior vena cava", nameHi: "ऊर्ध्व महाशिरा",
    info: "Carries oxygen-poor blood from the head and arms into the right atrium.",
    infoHi: "सिर और बाँहों से ऑक्सीजन-रहित रक्त को दाएँ आलिंद तक लाती है।",
    points: [[16, 4], [28, 4], [28, 30], [16, 30]] },
  { id: "heart-aorta", name: "Aorta", nameHi: "महाधमनी",
    info: "The body's largest artery. It carries oxygen-rich blood from the left ventricle to the whole body.",
    infoHi: "शरीर की सबसे बड़ी धमनी। यह बाएँ निलय से ऑक्सीजन-युक्त रक्त को पूरे शरीर में ले जाती है।",
    points: [[38, 30], [38, 14], [44, 6], [54, 4], [62, 10], [62, 30], [54, 30], [54, 16], [50, 14], [46, 18], [46, 30]] },
  { id: "heart-pa", name: "Pulmonary artery", nameHi: "फुफ्फुसीय धमनी",
    info: "Carries oxygen-poor blood from the right ventricle to the lungs.",
    infoHi: "दाएँ निलय से ऑक्सीजन-रहित रक्त को फेफड़ों तक ले जाती है।",
    points: [[68, 30], [68, 12], [76, 6], [86, 8], [88, 16], [88, 30], [80, 30], [80, 16], [76, 14], [76, 30]] },
  { id: "heart-ra", name: "Right atrium", nameHi: "दायाँ आलिंद",
    info: "Receives oxygen-poor blood from the body and passes it to the right ventricle.",
    infoHi: "शरीर से आया ऑक्सीजन-रहित रक्त प्राप्त करता है और उसे दाएँ निलय में भेजता है।",
    points: [[14, 36], [22, 34], [44, 34], [46, 38], [46, 52], [14, 52]] },
  { id: "heart-la", name: "Left atrium", nameHi: "बायाँ आलिंद",
    info: "Receives oxygen-rich blood from the lungs and passes it to the left ventricle.",
    infoHi: "फेफड़ों से आया ऑक्सीजन-युक्त रक्त प्राप्त करता है और उसे बाएँ निलय में भेजता है।",
    points: [[54, 34], [76, 34], [84, 36], [86, 42], [86, 52], [54, 52]] },
  { id: "heart-rv", name: "Right ventricle", nameHi: "दायाँ निलय",
    info: "Pumps oxygen-poor blood to the lungs.",
    infoHi: "ऑक्सीजन-रहित रक्त को फेफड़ों की ओर पंप करता है।",
    points: [[14, 56], [46, 56], [46, 80], [38, 92], [26, 92], [14, 80]] },
  { id: "heart-lv", name: "Left ventricle", nameHi: "बायाँ निलय",
    info: "The strongest chamber. It pumps oxygen-rich blood out to the whole body.",
    infoHi: "सबसे मज़बूत कक्ष। यह ऑक्सीजन-युक्त रक्त को पूरे शरीर में पंप करता है।",
    points: [[54, 56], [86, 56], [86, 76], [74, 92], [60, 94], [54, 84]] },
];

const plantParts: P[] = [
  { id: "plant-wall", name: "Cell wall", nameHi: "कोशिका भित्ति",
    info: "A stiff outer layer that gives the plant cell its shape and strength.",
    infoHi: "कठोर बाहरी परत जो पादप कोशिका को आकार और मज़बूती देती है।",
    points: [[4, 10], [10, 4], [90, 4], [96, 10], [96, 90], [90, 96], [10, 96], [4, 90]] },
  { id: "plant-cytoplasm", name: "Cytoplasm", nameHi: "कोशिकाद्रव्य",
    info: "The jelly-like fluid that fills the cell and holds the other parts.",
    infoHi: "जेली जैसा तरल पदार्थ जो कोशिका को भरता है और अन्य भागों को थामे रखता है।",
    points: [[9, 14], [14, 9], [86, 9], [91, 14], [91, 86], [86, 91], [14, 91], [9, 86]] },
  { id: "plant-vacuole", name: "Large central vacuole", nameHi: "बड़ी केंद्रीय रिक्तिका",
    info: "Stores water and nutrients and keeps the cell firm.",
    infoHi: "पानी और पोषक तत्व जमा करती है और कोशिका को कड़ा रखती है।",
    points: [[34, 30], [46, 26], [70, 28], [78, 40], [76, 66], [64, 78], [44, 80], [34, 68], [30, 48]] },
  { id: "plant-nucleus", name: "Nucleus", nameHi: "केंद्रक",
    info: "The control centre. It holds the cell's genetic material.",
    infoHi: "नियंत्रण केंद्र। इसमें कोशिका की आनुवंशिक सामग्री होती है।",
    points: [[31, 24], [29, 30], [22, 33], [15, 30], [13, 24], [15, 18], [22, 15], [29, 18]] },
  { id: "plant-chloroplast", name: "Chloroplast", nameHi: "हरितलवक",
    info: "Uses sunlight to make food for the plant by photosynthesis.",
    infoHi: "प्रकाश संश्लेषण द्वारा सूर्य के प्रकाश से पौधे के लिए भोजन बनाता है।",
    points: [[32, 70], [29, 74], [22, 76], [15, 74], [12, 70], [15, 66], [22, 64], [29, 66]] },
  { id: "plant-mito", name: "Mitochondrion", nameHi: "माइटोकॉन्ड्रिया",
    info: "Releases energy from food so the cell can work.",
    infoHi: "भोजन से ऊर्जा निकालता है ताकि कोशिका काम कर सके।",
    points: [[86, 19], [84, 23], [78, 25], [72, 23], [70, 19], [72, 15], [78, 13], [84, 15]] },
];

const digestiveParts: P[] = [
  { id: "dig-mouth", name: "Mouth", nameHi: "मुख",
    info: "Where food is chewed and mixed with saliva.",
    infoHi: "यहाँ भोजन चबाया जाता है और लार में मिलता है।",
    points: [[40, 2], [60, 2], [64, 8], [60, 14], [40, 14], [36, 8]] },
  { id: "dig-esophagus", name: "Esophagus", nameHi: "ग्रासनली",
    info: "A muscular tube that pushes food down to the stomach.",
    infoHi: "मांसपेशियों वाली नली जो भोजन को आमाशय तक धकेलती है।",
    points: [[46, 14], [54, 14], [54, 34], [46, 34]] },
  { id: "dig-liver", name: "Liver", nameHi: "यकृत",
    info: "Makes bile, which helps break down fats.",
    infoHi: "पित्त बनाता है, जो वसा को पचाने में मदद करता है।",
    points: [[14, 34], [42, 32], [46, 44], [40, 52], [22, 52], [12, 44]] },
  { id: "dig-stomach", name: "Stomach", nameHi: "आमाशय",
    info: "Churns food with acid and enzymes to start breaking down proteins.",
    infoHi: "अम्ल और एंज़ाइम से भोजन को मथता है और प्रोटीन का पाचन शुरू करता है।",
    points: [[58, 32], [74, 32], [86, 40], [84, 52], [70, 56], [60, 52], [60, 44]] },
  { id: "dig-large", name: "Large intestine", nameHi: "बड़ी आंत",
    info: "Absorbs water from the leftover food and forms waste.",
    infoHi: "बचे हुए भोजन से पानी सोखती है और मल बनाती है।",
    points: [[18, 60], [82, 60], [82, 86], [70, 86], [70, 68], [30, 68], [30, 86], [18, 86]] },
  { id: "dig-small", name: "Small intestine", nameHi: "छोटी आंत",
    info: "Most digestion finishes here, and nutrients pass into the blood.",
    infoHi: "अधिकांश पाचन यहीं पूरा होता है और पोषक तत्व रक्त में चले जाते हैं।",
    points: [[34, 72], [66, 72], [66, 80], [60, 85], [40, 85], [34, 80]] },
  { id: "dig-rectum", name: "Rectum", nameHi: "मलाशय",
    info: "Stores waste until it leaves the body.",
    infoHi: "अपशिष्ट को शरीर से बाहर निकलने तक जमा रखता है।",
    points: [[40, 89], [60, 89], [60, 98], [40, 98]] },
];

function demo(id: string, title: string, file: string, parts: P[]): Lesson {
  return { id, title, imageUrl: `/demo/${file}.svg`, width: 1000, height: 1000, language: "en", published: true, parts };
}

export const DEMO_LESSONS: Record<string, Lesson> = {
  "demo-heart": demo("demo-heart", "The human heart", "heart", heartParts),
  "demo-plant-cell": demo("demo-plant-cell", "A plant cell", "plant-cell", plantParts),
  "demo-digestive": demo("demo-digestive", "The digestive system", "digestive", digestiveParts),
};

/** Fill colours for the generated drawings, by part id. */
export const DEMO_COLORS: Record<string, string> = {
  "heart-svc": "#7aa2d6", "heart-aorta": "#d65a5a", "heart-pa": "#6f8fd0",
  "heart-ra": "#9db7e3", "heart-la": "#e89a9a", "heart-rv": "#7f9bd1", "heart-lv": "#d96e6e",
  "plant-wall": "#7bb369", "plant-cytoplasm": "#e6f1d0", "plant-vacuole": "#9fd3e6",
  "plant-nucleus": "#9a7fc4", "plant-chloroplast": "#3f9a4a", "plant-mito": "#e8a04a",
  "dig-mouth": "#e88b8b", "dig-esophagus": "#e6b07a", "dig-liver": "#9a5a3c",
  "dig-stomach": "#e7c15c", "dig-large": "#c98a6a", "dig-small": "#f0b6c4", "dig-rectum": "#a86a5a",
};
