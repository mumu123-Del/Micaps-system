import { BusinessLanguageShell } from '@/modules/operations/BusinessLanguage';
export default function OperationsLayout({children}:{children:React.ReactNode}){
  return <BusinessLanguageShell>{children}</BusinessLanguageShell>;
}
