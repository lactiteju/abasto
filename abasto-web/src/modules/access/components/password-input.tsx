import { EyeIcon, EyeOffIcon, KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { generateStorePassword } from '#/modules/customers/lib/store-password'

type PasswordInputProps = {
  id: string
  value: string
  onChange: (value: string) => void
}

/** Password field the owner can type into or fill with a generated one. */
export function PasswordInput({ id, value, onChange }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="flex gap-2">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        className="min-w-0 flex-1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <Button
        type="button"
        variant="outline"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        onClick={() => setVisible((shown) => !shown)}
      >
        {visible ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          onChange(generateStorePassword())
          setVisible(true)
        }}
      >
        <KeyRoundIcon size={16} aria-hidden />
        Generar
      </Button>
    </div>
  )
}
