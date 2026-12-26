import { Link, useSearchParams } from 'react-router-dom'
import { AuthCard } from '../components/AuthCard.jsx'
import VerifyEmailForm from '../components/VerifyEmailForm.jsx'

/** /verify-email on its own: for somebody who signed up earlier and is coming back with the code. */
export default function VerifyEmail() {
  const [params] = useSearchParams()
  return (
    <AuthCard
      title="Enter your code"
      sub="Confirm the email you signed up with."
      footer={<>Already confirmed? <Link to="/sign-in" className="font-medium text-orange-700 hover:underline">Sign in</Link></>}
    >
      <VerifyEmailForm initialEmail={params.get('email') || ''} />
    </AuthCard>
  )
}
